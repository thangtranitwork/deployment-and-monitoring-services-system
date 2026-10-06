package main

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"golang.org/x/crypto/bcrypt"
)

type BcryptHashRequest struct {
	Password string `json:"password"`
	Rounds   int    `json:"rounds"`
}

type BcryptHashResponse struct {
	Hash  string `json:"hash"`
	Error string `json:"error,omitempty"`
}

type BcryptVerifyRequest struct {
	Password string `json:"password"`
	Hash     string `json:"hash"`
}

type BcryptVerifyResponse struct {
	Valid bool   `json:"valid"`
	Error string `json:"error,omitempty"`
}

type ProxyRequest struct {
	Method  string            `json:"method"`
	URL     string            `json:"url"`
	Headers map[string]string `json:"headers"`
	Body    string            `json:"body"`
}

type ProxyResponse struct {
	Status     int               `json:"status"`
	StatusText string            `json:"status_text"`
	Headers    map[string]string `json:"headers"`
	Body       string            `json:"body"`
	IsBase64   bool              `json:"is_base64"`
	TimeMs     int64             `json:"time_ms"`
	Error      string            `json:"error,omitempty"`
}

type DNSLookupRequest struct {
	Domain    string `json:"domain"`
	Type      string `json:"type"`       // A, AAAA, MX, NS, TXT, CNAME, ALL
	DNSServer string `json:"dns_server"` // optional custom IP (e.g. 8.8.8.8)
}

type DNSRecord struct {
	Type  string `json:"type"`
	Value string `json:"value"`
	TTL   uint32 `json:"ttl,omitempty"`
}

type GeoIPInfo struct {
	IP          string  `json:"ip"`
	Country     string  `json:"country"`
	CountryCode string  `json:"country_code"`
	City        string  `json:"city"`
	ISP         string  `json:"isp"`
	Lat         float64 `json:"lat"`
	Lon         float64 `json:"lon"`
}

type DNSLookupResponse struct {
	Records []DNSRecord `json:"records"`
	Whois   string      `json:"whois"`
	GeoIP   *GeoIPInfo  `json:"geoip,omitempty"`
	Error   string      `json:"error,omitempty"`
}

func bcryptHashHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req BcryptHashRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	cost := req.Rounds
	if cost < 4 || cost > 31 {
		cost = bcrypt.DefaultCost
	}

	hashedBytes, err := bcrypt.GenerateFromPassword([]byte(req.Password), cost)
	w.Header().Set("Content-Type", "application/json")
	if err != nil {
		json.NewEncoder(w).Encode(BcryptHashResponse{Error: err.Error()})
		return
	}

	json.NewEncoder(w).Encode(BcryptHashResponse{Hash: string(hashedBytes)})
}

func bcryptVerifyHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req BcryptVerifyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	err := bcrypt.CompareHashAndPassword([]byte(req.Hash), []byte(req.Password))
	w.Header().Set("Content-Type", "application/json")
	if err != nil {
		json.NewEncoder(w).Encode(BcryptVerifyResponse{Valid: false})
		return
	}

	json.NewEncoder(w).Encode(BcryptVerifyResponse{Valid: true})
}

type HmacGeneratorRequest struct {
	ClientID  string `json:"client_id"`
	SecretKey string `json:"secret_key"`
	Timestamp string `json:"timestamp"`
	Method    string `json:"method"`
	URL       string `json:"url"`
	Body      string `json:"body"`
}

type HmacGeneratorResponse struct {
	Timestamp  string            `json:"timestamp"`
	Signature  string            `json:"signature"`
	SigningStr string            `json:"signing_string"`
	Headers    map[string]string `json:"headers"`
	CurlCmd    string            `json:"curl_cmd"`
	Error      string            `json:"error,omitempty"`
}

func hmacHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req HmacGeneratorRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		json.NewEncoder(w).Encode(HmacGeneratorResponse{Error: "Invalid request body: " + err.Error()})
		return
	}

	if req.SecretKey == "" {
		json.NewEncoder(w).Encode(HmacGeneratorResponse{Error: "Secret Key is required"})
		return
	}

	tsStr := req.Timestamp
	if tsStr == "" {
		tsStr = strconv.FormatInt(time.Now().Unix(), 10)
	}

	signingString := tsStr + "\n" + req.Body
	h := hmac.New(sha256.New, []byte(req.SecretKey))
	h.Write([]byte(signingString))
	sig := hex.EncodeToString(h.Sum(nil))

	headers := map[string]string{
		"X-Client-Id": req.ClientID,
		"X-Timestamp": tsStr,
		"X-Signature": sig,
	}
	if req.Body != "" {
		headers["Content-Type"] = "application/json"
	}

	var curlBuilder strings.Builder
	method := strings.ToUpper(req.Method)
	if method == "" {
		method = "GET"
	}
	curlBuilder.WriteString(fmt.Sprintf("curl -X %s '%s'", method, req.URL))
	if req.ClientID != "" {
		curlBuilder.WriteString(fmt.Sprintf(" \\\n  -H 'X-Client-Id: %s'", req.ClientID))
	}
	curlBuilder.WriteString(fmt.Sprintf(" \\\n  -H 'X-Timestamp: %s'", tsStr))
	curlBuilder.WriteString(fmt.Sprintf(" \\\n  -H 'X-Signature: %s'", sig))

	if req.Body != "" {
		curlBuilder.WriteString(" \\\n  -H 'Content-Type: application/json'")
		curlBuilder.WriteString(fmt.Sprintf(" \\\n  -d '%s'", req.Body))
	}

	json.NewEncoder(w).Encode(HmacGeneratorResponse{
		Timestamp:  tsStr,
		Signature:  sig,
		SigningStr: signingString,
		Headers:    headers,
		CurlCmd:    curlBuilder.String(),
	})
}

func curlProxyHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req ProxyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	if req.Method == "" {
		req.Method = "GET"
	}

	client := &http.Client{
		Timeout: 30 * time.Second,
	}

	var bodyReader io.Reader
	if req.Body != "" {
		bodyReader = bytes.NewReader([]byte(req.Body))
	}

	httpReq, err := http.NewRequest(req.Method, req.URL, bodyReader)
	w.Header().Set("Content-Type", "application/json")
	if err != nil {
		json.NewEncoder(w).Encode(ProxyResponse{Error: "Failed to create HTTP request: " + err.Error()})
		return
	}

	for k, v := range req.Headers {
		httpReq.Header.Set(k, v)
	}

	start := time.Now()
	resp, err := client.Do(httpReq)
	duration := time.Since(start)

	if err != nil {
		json.NewEncoder(w).Encode(ProxyResponse{Error: "Failed to execute HTTP request: " + err.Error()})
		return
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		json.NewEncoder(w).Encode(ProxyResponse{Error: "Failed to read response body: " + err.Error()})
		return
	}

	respHeaders := make(map[string]string)
	for k, v := range resp.Header {
		if len(v) > 0 {
			respHeaders[k] = v[0]
		}
	}

	json.NewEncoder(w).Encode(ProxyResponse{
		Status:     resp.StatusCode,
		StatusText: resp.Status,
		Headers:    respHeaders,
		Body:       base64.StdEncoding.EncodeToString(respBody),
		IsBase64:   true,
		TimeMs:     duration.Milliseconds(),
	})
}

// DNS Dig / Lookup handler
func dnsLookupHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req DNSLookupRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	records, err := lookupDNSRecords(ctx, req.Domain, req.Type, req.DNSServer)
	w.Header().Set("Content-Type", "application/json")
	if err != nil {
		json.NewEncoder(w).Encode(DNSLookupResponse{Error: "DNS Lookup failed: " + err.Error()})
		return
	}

	// WHOIS lookup
	whoisText, _ := queryWhois(req.Domain)

	// GeoIP info from first A record
	var geoIP *GeoIPInfo
	for _, rec := range records {
		if rec.Type == "A" {
			g, err := fetchGeoIP(rec.Value)
			if err == nil {
				geoIP = g
				break
			}
		}
	}

	json.NewEncoder(w).Encode(DNSLookupResponse{
		Records: records,
		Whois:   whoisText,
		GeoIP:   geoIP,
	})
}

func lookupDNSRecords(ctx context.Context, domain string, recordType string, dnsServer string) ([]DNSRecord, error) {
	var resolver *net.Resolver
	if dnsServer != "" {
		resolver = &net.Resolver{
			PreferGo: true,
			Dial: func(ctx context.Context, network, address string) (net.Conn, error) {
				d := net.Dialer{
					Timeout: 3 * time.Second,
				}
				return d.DialContext(ctx, "udp", dnsServer+":53")
			},
		}
	} else {
		resolver = net.DefaultResolver
	}

	var records []DNSRecord
	lookupType := strings.ToUpper(recordType)

	// A records
	if lookupType == "A" || lookupType == "ALL" {
		ips, err := resolver.LookupIP(ctx, "ip4", domain)
		if err == nil {
			for _, ip := range ips {
				records = append(records, DNSRecord{Type: "A", Value: ip.String()})
			}
		}
	}

	// AAAA records
	if lookupType == "AAAA" || lookupType == "ALL" {
		ips, err := resolver.LookupIP(ctx, "ip6", domain)
		if err == nil {
			for _, ip := range ips {
				records = append(records, DNSRecord{Type: "AAAA", Value: ip.String()})
			}
		}
	}

	// MX records
	if lookupType == "MX" || lookupType == "ALL" {
		mxs, err := resolver.LookupMX(ctx, domain)
		if err == nil {
			for _, mx := range mxs {
				records = append(records, DNSRecord{Type: "MX", Value: fmt.Sprintf("%d %s", mx.Pref, mx.Host)})
			}
		}
	}

	// NS records
	if lookupType == "NS" || lookupType == "ALL" {
		nss, err := resolver.LookupNS(ctx, domain)
		if err == nil {
			for _, ns := range nss {
				records = append(records, DNSRecord{Type: "NS", Value: ns.Host})
			}
		}
	}

	// TXT records
	if lookupType == "TXT" || lookupType == "ALL" {
		txts, err := resolver.LookupTXT(ctx, domain)
		if err == nil {
			for _, txt := range txts {
				records = append(records, DNSRecord{Type: "TXT", Value: txt})
			}
		}
	}

	// CNAME records
	if lookupType == "CNAME" || lookupType == "ALL" {
		cname, err := resolver.LookupCNAME(ctx, domain)
		if err == nil && cname != "" && cname != domain+"." {
			records = append(records, DNSRecord{Type: "CNAME", Value: cname})
		}
	}

	return records, nil
}

func queryWhois(domain string) (string, error) {
	domain = strings.Replace(domain, "http://", "", 1)
	domain = strings.Replace(domain, "https://", "", 1)
	domain = strings.Replace(domain, "www.", "", 1)
	domain = strings.Split(domain, "/")[0]
	domain = strings.Split(domain, "?")[0]
	domain = strings.TrimSpace(domain)

	parts := strings.Split(domain, ".")
	if len(parts) < 2 {
		return "", fmt.Errorf("invalid domain format")
	}

	tld := parts[len(parts)-1]
	whoisServer := tld + ".whois-servers.net"

	switch tld {
	case "vn":
		whoisServer = "whois.vnnic.vn"
	case "com", "net":
		whoisServer = "whois.verisign-grs.com"
	case "org":
		whoisServer = "whois.pir.org"
	case "io":
		whoisServer = "whois.nic.io"
	case "me":
		whoisServer = "whois.nic.me"
	case "cc":
		whoisServer = "whois.nic.cc"
	case "cn":
		whoisServer = "whois.cnnic.cn"
	}

	conn, err := net.DialTimeout("tcp", whoisServer+":43", 5*time.Second)
	if err != nil {
		whoisServer = "whois.iana.org"
		conn, err = net.DialTimeout("tcp", whoisServer+":43", 5*time.Second)
		if err != nil {
			return "", err
		}
	}
	defer conn.Close()

	conn.Write([]byte(domain + "\r\n"))
	conn.SetReadDeadline(time.Now().Add(10 * time.Second))

	var buf bytes.Buffer
	_, err = io.Copy(&buf, conn)
	if err != nil {
		return "", err
	}

	return buf.String(), nil
}

type IpApiGeoResponse struct {
	Status      string  `json:"status"`
	Country     string  `json:"country"`
	CountryCode string  `json:"countryCode"`
	City        string  `json:"city"`
	ISP         string  `json:"isp"`
	Lat         float64 `json:"lat"`
	Lon         float64 `json:"lon"`
	Message     string  `json:"message"`
}

func fetchGeoIP(ip string) (*GeoIPInfo, error) {
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get("http://ip-api.com/json/" + ip)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var ipApiResp IpApiGeoResponse
	if err := json.NewDecoder(resp.Body).Decode(&ipApiResp); err != nil {
		return nil, err
	}

	if ipApiResp.Status == "fail" {
		return nil, fmt.Errorf("ip-api failed: %s", ipApiResp.Message)
	}

	return &GeoIPInfo{
		IP:          ip,
		Country:     ipApiResp.Country,
		CountryCode: ipApiResp.CountryCode,
		City:        ipApiResp.City,
		ISP:         ipApiResp.ISP,
		Lat:         ipApiResp.Lat,
		Lon:         ipApiResp.Lon,
	}, nil
}

// SQL Preview & Schema Tool Handlers

type SQLTableColumn struct {
	Field   string  `json:"field"`
	Type    string  `json:"type"`
	Null    string  `json:"null"`
	Key     string  `json:"key"`
	Default *string `json:"default"`
	Extra   string  `json:"extra"`
}

type SQLPreviewRequest struct {
	SQL   string `json:"sql"`
	Table string `json:"table,omitempty"`
}

type SQLRowDiff struct {
	RowIndex int                    `json:"row_index"`
	Before   map[string]interface{} `json:"before"`
	After    map[string]interface{} `json:"after"`
	Changed  map[string]bool        `json:"changed"`
}

type SQLPreviewResponse struct {
	Success      bool                     `json:"success"`
	Error        string                   `json:"error,omitempty"`
	Operation    string                   `json:"operation"`
	Table        string                   `json:"table,omitempty"`
	TableEngine  string                   `json:"table_engine,omitempty"`
	RowsAffected int64                    `json:"rows_affected"`
	LastInsertID int64                    `json:"last_insert_id"`
	TimeMs       int64                    `json:"time_ms"`
	Columns      []string                 `json:"columns,omitempty"`
	Schema       []SQLTableColumn         `json:"schema,omitempty"`
	BeforeRows   []map[string]interface{} `json:"before_rows,omitempty"`
	AfterRows    []map[string]interface{} `json:"after_rows,omitempty"`
	SelectRows   []map[string]interface{} `json:"select_rows,omitempty"`
	Diff         []SQLRowDiff             `json:"diff,omitempty"`
}

func sqlTablesHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	db, err := getDB()
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{"error": "Failed to connect DB: " + err.Error()})
		return
	}

	rows, err := db.Query("SHOW TABLES")
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{"error": "Failed to fetch tables: " + err.Error()})
		return
	}
	defer rows.Close()

	tables := []string{}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err == nil {
			tables = append(tables, name)
		}
	}
	json.NewEncoder(w).Encode(map[string]interface{}{"tables": tables})
}

func sqlSchemaHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	tableName := strings.TrimSpace(r.URL.Query().Get("table"))
	if tableName == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{"error": "Table parameter is required"})
		return
	}

	db, err := getDB()
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{"error": "Failed to connect DB: " + err.Error()})
		return
	}

	sanitizedTable := strings.ReplaceAll(tableName, "`", "")
	schema, err := fetchTableSchema(db, sanitizedTable)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{"error": "Failed to fetch schema: " + err.Error()})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{"table": sanitizedTable, "schema": schema})
}

func fetchTableSchema(db *sql.DB, tableName string) ([]SQLTableColumn, error) {
	rows, err := db.Query(fmt.Sprintf("DESCRIBE `%s`", tableName))
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var columns []SQLTableColumn
	for rows.Next() {
		var col SQLTableColumn
		var defVal sql.NullString
		if err := rows.Scan(&col.Field, &col.Type, &col.Null, &col.Key, &defVal, &col.Extra); err == nil {
			if defVal.Valid {
				str := defVal.String
				col.Default = &str
			}
			columns = append(columns, col)
		}
	}
	return columns, nil
}

func queryRowsToMap(rows *sql.Rows) ([]string, []map[string]interface{}, error) {
	cols, err := rows.Columns()
	if err != nil {
		return nil, nil, err
	}

	var results []map[string]interface{}
	for rows.Next() {
		columns := make([]interface{}, len(cols))
		columnPointers := make([]interface{}, len(cols))
		for i := range columns {
			columnPointers[i] = &columns[i]
		}

		if err := rows.Scan(columnPointers...); err != nil {
			return nil, nil, err
		}

		m := make(map[string]interface{})
		for i, colName := range cols {
			val := columnPointers[i].(*interface{})
			if *val == nil {
				m[colName] = nil
			} else if b, ok := (*val).([]byte); ok {
				m[colName] = string(b)
			} else {
				m[colName] = *val
			}
		}
		results = append(results, m)
	}
	return cols, results, nil
}

func extractTableName(sqlQuery string) (string, string) {
	cleanSQL := strings.TrimSpace(sqlQuery)
	upperSQL := strings.ToUpper(cleanSQL)

	var re *regexp.Regexp
	var op string

	if strings.HasPrefix(upperSQL, "UPDATE") {
		op = "UPDATE"
		re = regexp.MustCompile("(?i)^\\s*UPDATE\\s+[`\"]?([a-zA-Z0-9_]+)")
	} else if strings.HasPrefix(upperSQL, "INSERT") {
		op = "INSERT"
		re = regexp.MustCompile("(?i)^\\s*INSERT\\s+(?:INTO\\s+)?[`\"]?([a-zA-Z0-9_]+)")
	} else if strings.HasPrefix(upperSQL, "DELETE") {
		op = "DELETE"
		re = regexp.MustCompile("(?i)^\\s*DELETE\\s+FROM\\s+[`\"]?([a-zA-Z0-9_]+)")
	} else if strings.HasPrefix(upperSQL, "REPLACE") {
		op = "REPLACE"
		re = regexp.MustCompile("(?i)^\\s*REPLACE\\s+(?:INTO\\s+)?[`\"]?([a-zA-Z0-9_]+)")
	} else if strings.HasPrefix(upperSQL, "SELECT") {
		op = "SELECT"
		re = regexp.MustCompile("(?i)\\bFROM\\s+[`\"]?([a-zA-Z0-9_]+)")
	} else {
		op = "UNKNOWN"
	}

	if re != nil {
		matches := re.FindStringSubmatch(cleanSQL)
		if len(matches) > 1 {
			return op, matches[1]
		}
	}

	return op, ""
}

func parseUpdateSetClause(sqlQuery string) map[string]interface{} {
	updates := make(map[string]interface{})
	reSet := regexp.MustCompile(`(?i)\bSET\s+(.*?)(?:\s+WHERE\b|$)`)
	match := reSet.FindStringSubmatch(sqlQuery)
	if len(match) < 2 {
		return updates
	}

	setClause := strings.TrimSpace(match[1])

	var pairs []string
	var current strings.Builder
	inQuote := false
	quoteChar := byte(0)

	for i := 0; i < len(setClause); i++ {
		ch := setClause[i]
		if (ch == '\'' || ch == '"' || ch == '`') && (i == 0 || setClause[i-1] != '\\') {
			if !inQuote {
				inQuote = true
				quoteChar = ch
			} else if quoteChar == ch {
				inQuote = false
				quoteChar = 0
			}
		}
		if ch == ',' && !inQuote {
			pairs = append(pairs, current.String())
			current.Reset()
		} else {
			current.WriteByte(ch)
		}
	}
	if current.Len() > 0 {
		pairs = append(pairs, current.String())
	}

	for _, pair := range pairs {
		parts := strings.SplitN(pair, "=", 2)
		if len(parts) == 2 {
			col := strings.Trim(strings.TrimSpace(parts[0]), "`\" ")
			rawVal := strings.TrimSpace(parts[1])
			valStr := strings.Trim(rawVal, "'\"`")
			if strings.ToUpper(rawVal) == "NULL" {
				updates[col] = nil
			} else {
				updates[col] = valStr
			}
		}
	}
	return updates
}

func parseInsertValues(sqlQuery string, schema []SQLTableColumn) map[string]interface{} {
	row := make(map[string]interface{})
	for _, col := range schema {
		if col.Default != nil {
			row[col.Field] = *col.Default
		} else {
			row[col.Field] = nil
		}
	}

	reSet := regexp.MustCompile(`(?i)\bSET\s+(.*)`)
	if match := reSet.FindStringSubmatch(sqlQuery); len(match) > 1 {
		setUpdates := parseUpdateSetClause(sqlQuery)
		for k, v := range setUpdates {
			row[k] = v
		}
		return row
	}

	reCols := regexp.MustCompile(`(?i)\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)`)
	match := reCols.FindStringSubmatch(sqlQuery)
	if len(match) >= 3 {
		cols := strings.Split(match[1], ",")
		vals := strings.Split(match[2], ",")
		if len(cols) == len(vals) {
			for i := 0; i < len(cols); i++ {
				c := strings.Trim(strings.TrimSpace(cols[i]), "`\" ")
				vStr := strings.Trim(strings.TrimSpace(vals[i]), "'\"` ")
				if strings.ToUpper(vStr) == "NULL" {
					row[c] = nil
				} else {
					row[c] = vStr
				}
			}
		}
	}
	return row
}

func sqlPreviewHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req SQLPreviewRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		json.NewEncoder(w).Encode(SQLPreviewResponse{Success: false, Error: "Invalid request body: " + err.Error()})
		return
	}

	sqlQuery := strings.TrimRight(strings.TrimSpace(req.SQL), ";")
	if sqlQuery == "" {
		json.NewEncoder(w).Encode(SQLPreviewResponse{Success: false, Error: "SQL query cannot be empty"})
		return
	}

	op, targetTable := extractTableName(sqlQuery)
	if req.Table != "" {
		targetTable = req.Table
	}

	db, err := getDB()
	if err != nil {
		json.NewEncoder(w).Encode(SQLPreviewResponse{Success: false, Error: "Database connection error: " + err.Error()})
		return
	}

	resp := SQLPreviewResponse{
		Operation: op,
		Table:     targetTable,
	}

	if targetTable != "" {
		if schema, err := fetchTableSchema(db, targetTable); err == nil {
			resp.Schema = schema
		}
		var engine string
		if err := db.QueryRow("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", targetTable).Scan(&engine); err == nil {
			resp.TableEngine = engine
		}
	}

	start := time.Now()

	// 100% Safe Read-Only Simulation Handler (No DML is executed on DB)
	if op == "SELECT" {
		rows, err := db.Query(sqlQuery)
		resp.TimeMs = time.Since(start).Milliseconds()
		if err != nil {
			resp.Success = false
			resp.Error = err.Error()
			json.NewEncoder(w).Encode(resp)
			return
		}
		defer rows.Close()

		cols, selectRows, err := queryRowsToMap(rows)
		if err != nil {
			resp.Success = false
			resp.Error = "Error reading rows: " + err.Error()
			json.NewEncoder(w).Encode(resp)
			return
		}

		resp.Success = true
		resp.Columns = cols
		resp.SelectRows = selectRows
		resp.RowsAffected = int64(len(selectRows))
		json.NewEncoder(w).Encode(resp)
		return
	}

	reWhere := regexp.MustCompile(`(?i)\s+WHERE\s+(.*)`)
	whereMatch := reWhere.FindStringSubmatch(sqlQuery)
	whereClause := ""
	if len(whereMatch) > 1 {
		whereClause = whereMatch[1]
	}

	if op == "UPDATE" {
		if targetTable == "" {
			resp.Success = false
			resp.Error = "Could not identify target table name from UPDATE query."
			json.NewEncoder(w).Encode(resp)
			return
		}

		var selectQuery string
		if whereClause != "" {
			selectQuery = fmt.Sprintf("SELECT * FROM `%s` WHERE %s LIMIT 100", targetTable, whereClause)
		} else {
			selectQuery = fmt.Sprintf("SELECT * FROM `%s` LIMIT 100", targetTable)
		}

		rows, err := db.Query(selectQuery)
		resp.TimeMs = time.Since(start).Milliseconds()
		if err != nil {
			resp.Success = false
			resp.Error = "Read-Only SELECT failed: " + err.Error()
			json.NewEncoder(w).Encode(resp)
			return
		}
		defer rows.Close()

		cols, beforeRows, err := queryRowsToMap(rows)
		if err != nil {
			resp.Success = false
			resp.Error = "Error reading rows: " + err.Error()
			json.NewEncoder(w).Encode(resp)
			return
		}

		resp.Columns = cols
		resp.BeforeRows = beforeRows
		resp.RowsAffected = int64(len(beforeRows))

		updates := parseUpdateSetClause(sqlQuery)
		var afterRows []map[string]interface{}
		var diffs []SQLRowDiff

		for idx, bRow := range beforeRows {
			aRow := make(map[string]interface{})
			for k, v := range bRow {
				aRow[k] = v
			}
			changed := make(map[string]bool)
			for col, newVal := range updates {
				oldVal := aRow[col]
				aRow[col] = newVal
				if fmt.Sprintf("%v", oldVal) != fmt.Sprintf("%v", newVal) {
					changed[col] = true
				}
			}
			afterRows = append(afterRows, aRow)

			diffs = append(diffs, SQLRowDiff{
				RowIndex: idx,
				Before:   bRow,
				After:    aRow,
				Changed:  changed,
			})
		}

		resp.Success = true
		resp.AfterRows = afterRows
		resp.Diff = diffs
		json.NewEncoder(w).Encode(resp)
		return
	}

	if op == "DELETE" {
		if targetTable == "" {
			resp.Success = false
			resp.Error = "Could not identify target table name from DELETE query."
			json.NewEncoder(w).Encode(resp)
			return
		}

		var selectQuery string
		if whereClause != "" {
			selectQuery = fmt.Sprintf("SELECT * FROM `%s` WHERE %s LIMIT 100", targetTable, whereClause)
		} else {
			selectQuery = fmt.Sprintf("SELECT * FROM `%s` LIMIT 100", targetTable)
		}

		rows, err := db.Query(selectQuery)
		resp.TimeMs = time.Since(start).Milliseconds()
		if err != nil {
			resp.Success = false
			resp.Error = "Read-Only SELECT failed: " + err.Error()
			json.NewEncoder(w).Encode(resp)
			return
		}
		defer rows.Close()

		cols, beforeRows, err := queryRowsToMap(rows)
		if err != nil {
			resp.Success = false
			resp.Error = "Error reading rows: " + err.Error()
			json.NewEncoder(w).Encode(resp)
			return
		}

		resp.Success = true
		resp.Columns = cols
		resp.BeforeRows = beforeRows
		resp.RowsAffected = int64(len(beforeRows))
		json.NewEncoder(w).Encode(resp)
		return
	}

	if op == "INSERT" || op == "REPLACE" {
		simulatedRow := parseInsertValues(sqlQuery, resp.Schema)
		var cols []string
		if len(resp.Schema) > 0 {
			for _, c := range resp.Schema {
				cols = append(cols, c.Field)
			}
		} else {
			for k := range simulatedRow {
				cols = append(cols, k)
			}
		}

		resp.TimeMs = time.Since(start).Milliseconds()
		resp.Success = true
		resp.Columns = cols
		resp.AfterRows = []map[string]interface{}{simulatedRow}
		resp.RowsAffected = 1
		json.NewEncoder(w).Encode(resp)
		return
	}

	resp.TimeMs = time.Since(start).Milliseconds()
	resp.Success = false
	resp.Error = "Unsupported SQL operation. Supported: SELECT, UPDATE, INSERT, DELETE, REPLACE."
	json.NewEncoder(w).Encode(resp)
}

// --- Android Wireless Debugging & Scrcpy Handlers ---

type AndroidDevice struct {
	Serial         string `json:"serial"`
	State          string `json:"state"` // device, offline, unauthorized
	Product        string `json:"product,omitempty"`
	Model          string `json:"model,omitempty"`
	Device         string `json:"device,omitempty"`
	TransportID    string `json:"transport_id,omitempty"`
	MarketName     string `json:"market_name,omitempty"`
	Manufacturer   string `json:"manufacturer,omitempty"`
	AndroidVersion string `json:"android_version,omitempty"`
	BatteryLevel   int    `json:"battery_level,omitempty"`
	IsWireless     bool   `json:"is_wireless"`
	ScrcpyRunning  bool   `json:"scrcpy_running"`
}

type AndroidDevicesResponse struct {
	AdbInstalled    bool            `json:"adb_installed"`
	ScrcpyInstalled bool            `json:"scrcpy_installed"`
	Devices         []AndroidDevice `json:"devices"`
	Error           string          `json:"error,omitempty"`
}

type AndroidConnectRequest struct {
	Address string `json:"address"`
}

type AndroidPairRequest struct {
	Address string `json:"address"`
	Code    string `json:"code"`
}

type AndroidTcpipRequest struct {
	Serial string `json:"serial"`
	Port   int    `json:"port"`
}

type AndroidActionResponse struct {
	Success bool   `json:"success"`
	Output  string `json:"output,omitempty"`
	Error   string `json:"error,omitempty"`
}

type AndroidScrcpyStartRequest struct {
	Serial        string `json:"serial"`
	TurnScreenOff bool   `json:"turn_screen_off"`
	StayAwake     bool   `json:"stay_awake"`
	NoAudio       bool   `json:"no_audio"`
	ReadOnly      bool   `json:"readonly"`
	AlwaysOnTop   bool   `json:"always_on_top"`
	Fullscreen    bool   `json:"fullscreen"`
	MaxSize       int    `json:"max_size"`
	BitRate       string `json:"bit_rate"`
}

type AndroidCommandRequest struct {
	Serial string `json:"serial"`
	Action string `json:"action"` // home, back, power, volume_up, volume_down, wake, open_url, reboot
	Value  string `json:"value,omitempty"`
}

var (
	scrcpyMu   sync.Mutex
	scrcpyCmds = make(map[string]*exec.Cmd)
)

func getGuiEnviron() []string {
	env := os.Environ()
	hasDisplay, hasWayland, hasXdg := false, false, false

	for _, e := range env {
		if strings.HasPrefix(e, "DISPLAY=") {
			hasDisplay = true
		}
		if strings.HasPrefix(e, "WAYLAND_DISPLAY=") {
			hasWayland = true
		}
		if strings.HasPrefix(e, "XDG_RUNTIME_DIR=") {
			hasXdg = true
		}
	}

	if !hasDisplay {
		env = append(env, "DISPLAY=:0")
	}
	if !hasWayland {
		env = append(env, "WAYLAND_DISPLAY=wayland-0")
	}
	if !hasXdg {
		env = append(env, "XDG_RUNTIME_DIR=/run/user/1000")
	}
	return env
}

func isScrcpyRunningForDevice(serial string) bool {
	scrcpyMu.Lock()
	defer scrcpyMu.Unlock()

	if cmd, ok := scrcpyCmds[serial]; ok && cmd != nil && cmd.Process != nil {
		if cmd.ProcessState == nil || !cmd.ProcessState.Exited() {
			if err := cmd.Process.Signal(syscall.Signal(0)); err == nil {
				return true
			}
		}
		delete(scrcpyCmds, serial)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, "pgrep", "-a", "scrcpy").Output()
	if err == nil {
		outStr := string(out)
		if serial != "" && strings.Contains(outStr, serial) {
			return true
		}
		lines := strings.Split(strings.TrimSpace(outStr), "\n")
		for _, line := range lines {
			if serial != "" && strings.Contains(line, serial) {
				return true
			}
			if !strings.Contains(line, "-s ") && len(lines) == 1 && strings.Contains(line, "scrcpy") {
				return true
			}
		}
	}

	return false
}

func stopScrcpyForDevice(serial string) {
	scrcpyMu.Lock()
	if cmd, ok := scrcpyCmds[serial]; ok && cmd != nil && cmd.Process != nil {
		_ = cmd.Process.Kill()
		delete(scrcpyCmds, serial)
	}
	scrcpyMu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if serial != "" {
		_ = exec.CommandContext(ctx, "pkill", "-f", "scrcpy.*"+serial).Run()
	} else {
		_ = exec.CommandContext(ctx, "pkill", "scrcpy").Run()
	}
}

func androidDevicesHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	_, errAdb := exec.LookPath("adb")
	_, errScrcpy := exec.LookPath("scrcpy")

	resp := AndroidDevicesResponse{
		AdbInstalled:    errAdb == nil,
		ScrcpyInstalled: errScrcpy == nil,
		Devices:         []AndroidDevice{},
	}

	if errAdb != nil {
		resp.Error = "ADB is not installed or not found in PATH."
		json.NewEncoder(w).Encode(resp)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, "adb", "devices", "-l")
	out, err := cmd.CombinedOutput()
	if err != nil {
		resp.Error = fmt.Sprintf("Failed to run adb devices: %v (%s)", err, strings.TrimSpace(string(out)))
		json.NewEncoder(w).Encode(resp)
		return
	}

	lines := strings.Split(string(out), "\n")
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "List of devices") || strings.HasPrefix(line, "*") {
			continue
		}

		parts := strings.Fields(line)
		if len(parts) < 2 {
			continue
		}

		dev := AndroidDevice{
			Serial:     parts[0],
			State:      parts[1],
			IsWireless: strings.Contains(parts[0], ":"),
		}

		for _, p := range parts[2:] {
			if strings.HasPrefix(p, "product:") {
				dev.Product = strings.TrimPrefix(p, "product:")
			} else if strings.HasPrefix(p, "model:") {
				dev.Model = strings.TrimPrefix(p, "model:")
			} else if strings.HasPrefix(p, "device:") {
				dev.Device = strings.TrimPrefix(p, "device:")
			} else if strings.HasPrefix(p, "transport_id:") {
				dev.TransportID = strings.TrimPrefix(p, "transport_id:")
			}
		}

		dev.ScrcpyRunning = isScrcpyRunningForDevice(dev.Serial)

		// Fetch rich device info if device is online
		if dev.State == "device" {
			infoCtx, infoCancel := context.WithTimeout(context.Background(), 2*time.Second)
			infoCmd := exec.CommandContext(infoCtx, "adb", "-s", dev.Serial, "shell",
				"getprop ro.product.manufacturer; getprop ro.product.marketname; getprop ro.build.version.release; dumpsys battery | grep -m 1 level")
			if infoOut, err := infoCmd.Output(); err == nil {
				infoLines := strings.Split(string(infoOut), "\n")
				if len(infoLines) > 0 {
					dev.Manufacturer = strings.TrimSpace(infoLines[0])
				}
				if len(infoLines) > 1 {
					dev.MarketName = strings.TrimSpace(infoLines[1])
				}
				if len(infoLines) > 2 {
					dev.AndroidVersion = strings.TrimSpace(infoLines[2])
				}
				if len(infoLines) > 3 {
					batLine := strings.TrimSpace(infoLines[3])
					if idx := strings.Index(batLine, "level:"); idx != -1 {
						valStr := strings.TrimSpace(batLine[idx+6:])
						if batVal, err := strconv.Atoi(valStr); err == nil {
							dev.BatteryLevel = batVal
						}
					}
				}
			}
			infoCancel()
		}

		resp.Devices = append(resp.Devices, dev)
	}

	json.NewEncoder(w).Encode(resp)
}

func androidConnectHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AndroidConnectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Address) == "" {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: "Address (IP:Port) is required"})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, "adb", "connect", strings.TrimSpace(req.Address))
	out, err := cmd.CombinedOutput()
	outStr := strings.TrimSpace(string(out))

	if err != nil || strings.Contains(strings.ToLower(outStr), "failed") || strings.Contains(strings.ToLower(outStr), "unable") {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Output: outStr, Error: fmt.Sprintf("Connect failed: %s", outStr)})
		return
	}

	json.NewEncoder(w).Encode(AndroidActionResponse{Success: true, Output: outStr})
}

func androidPairHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AndroidPairRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Address) == "" || strings.TrimSpace(req.Code) == "" {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: "Address (IP:Port) and Pairing Code are required"})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, "adb", "pair", strings.TrimSpace(req.Address), strings.TrimSpace(req.Code))
	out, err := cmd.CombinedOutput()
	outStr := strings.TrimSpace(string(out))

	if err != nil || !strings.Contains(strings.ToLower(outStr), "success") {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Output: outStr, Error: fmt.Sprintf("Pair failed: %s", outStr)})
		return
	}

	json.NewEncoder(w).Encode(AndroidActionResponse{Success: true, Output: outStr})
}

func androidDisconnectHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AndroidConnectRequest
	_ = json.NewDecoder(r.Body).Decode(&req)

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	var cmd *exec.Cmd
	if strings.TrimSpace(req.Address) != "" {
		cmd = exec.CommandContext(ctx, "adb", "disconnect", strings.TrimSpace(req.Address))
	} else {
		cmd = exec.CommandContext(ctx, "adb", "disconnect")
	}

	out, err := cmd.CombinedOutput()
	outStr := strings.TrimSpace(string(out))
	if err != nil {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Output: outStr, Error: err.Error()})
		return
	}

	json.NewEncoder(w).Encode(AndroidActionResponse{Success: true, Output: outStr})
}

func androidTcpipHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AndroidTcpipRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: "Invalid request payload"})
		return
	}

	port := req.Port
	if port <= 0 {
		port = 5555
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	var cmd *exec.Cmd
	if strings.TrimSpace(req.Serial) != "" {
		cmd = exec.CommandContext(ctx, "adb", "-s", strings.TrimSpace(req.Serial), "tcpip", strconv.Itoa(port))
	} else {
		cmd = exec.CommandContext(ctx, "adb", "tcpip", strconv.Itoa(port))
	}

	out, err := cmd.CombinedOutput()
	outStr := strings.TrimSpace(string(out))
	if err != nil {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Output: outStr, Error: fmt.Sprintf("Failed to enable TCP/IP: %v", err)})
		return
	}

	json.NewEncoder(w).Encode(AndroidActionResponse{Success: true, Output: outStr})
}

func androidScrcpyStartHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AndroidScrcpyStartRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: "Invalid request payload"})
		return
	}

	args := []string{}
	if strings.TrimSpace(req.Serial) != "" {
		args = append(args, "-s", strings.TrimSpace(req.Serial))
	}
	if req.TurnScreenOff {
		args = append(args, "-S")
	}
	if req.StayAwake {
		args = append(args, "-w")
	}
	if req.NoAudio {
		args = append(args, "--no-audio")
	}
	if req.ReadOnly {
		args = append(args, "--no-control")
	}
	if req.AlwaysOnTop {
		args = append(args, "--always-on-top")
	}
	if req.Fullscreen {
		args = append(args, "--fullscreen")
	}
	if req.MaxSize > 0 {
		args = append(args, "-m", strconv.Itoa(req.MaxSize))
	}
	if strings.TrimSpace(req.BitRate) != "" {
		args = append(args, "-b", strings.TrimSpace(req.BitRate))
	}

	cmd := exec.Command("scrcpy", args...)
	cmd.Env = getGuiEnviron()

	var outBuf bytes.Buffer
	cmd.Stdout = &outBuf
	cmd.Stderr = &outBuf

	if err := cmd.Start(); err != nil {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: fmt.Sprintf("Failed to launch scrcpy: %v", err)})
		return
	}

	scrcpyMu.Lock()
	scrcpyCmds[req.Serial] = cmd
	scrcpyMu.Unlock()

	go func() {
		_ = cmd.Wait()
		scrcpyMu.Lock()
		if scrcpyCmds[req.Serial] == cmd {
			delete(scrcpyCmds, req.Serial)
		}
		scrcpyMu.Unlock()
	}()

	json.NewEncoder(w).Encode(AndroidActionResponse{Success: true, Output: fmt.Sprintf("Scrcpy started (PID: %d)", cmd.Process.Pid)})
}

func androidScrcpyStopHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AndroidScrcpyStartRequest
	_ = json.NewDecoder(r.Body).Decode(&req)

	stopScrcpyForDevice(req.Serial)
	json.NewEncoder(w).Encode(AndroidActionResponse{Success: true, Output: "Scrcpy stopped"})
}

func androidScreenshotHandler(w http.ResponseWriter, r *http.Request) {
	serial := strings.TrimSpace(r.URL.Query().Get("serial"))

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	var cmd *exec.Cmd
	if serial != "" {
		cmd = exec.CommandContext(ctx, "adb", "-s", serial, "exec-out", "screencap", "-p")
	} else {
		cmd = exec.CommandContext(ctx, "adb", "exec-out", "screencap", "-p")
	}

	var imgBuf bytes.Buffer
	cmd.Stdout = &imgBuf
	var errBuf bytes.Buffer
	cmd.Stderr = &errBuf

	if err := cmd.Run(); err != nil || imgBuf.Len() == 0 {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(AndroidActionResponse{
			Success: false,
			Error:   fmt.Sprintf("Failed to capture screenshot: %v (%s)", err, strings.TrimSpace(errBuf.String())),
		})
		return
	}

	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, &imgBuf)
}

func androidCommandHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req AndroidCommandRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: "Invalid request payload"})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	baseArgs := []string{}
	if strings.TrimSpace(req.Serial) != "" {
		baseArgs = append(baseArgs, "-s", strings.TrimSpace(req.Serial))
	}

	var cmdArgs []string
	switch req.Action {
	case "home":
		cmdArgs = append(baseArgs, "shell", "input", "keyevent", "3")
	case "back":
		cmdArgs = append(baseArgs, "shell", "input", "keyevent", "4")
	case "power":
		cmdArgs = append(baseArgs, "shell", "input", "keyevent", "26")
	case "wake":
		cmdArgs = append(baseArgs, "shell", "input", "keyevent", "224")
	case "volume_up":
		cmdArgs = append(baseArgs, "shell", "input", "keyevent", "24")
	case "volume_down":
		cmdArgs = append(baseArgs, "shell", "input", "keyevent", "25")
	case "open_url":
		urlVal := strings.TrimSpace(req.Value)
		if urlVal == "" {
			json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: "URL value is required"})
			return
		}
		cmdArgs = append(baseArgs, "shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", urlVal)
	case "reboot":
		cmdArgs = append(baseArgs, "reboot")
	default:
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Error: fmt.Sprintf("Unsupported action: %s", req.Action)})
		return
	}

	cmd := exec.CommandContext(ctx, "adb", cmdArgs...)
	out, err := cmd.CombinedOutput()
	outStr := strings.TrimSpace(string(out))
	if err != nil {
		json.NewEncoder(w).Encode(AndroidActionResponse{Success: false, Output: outStr, Error: err.Error()})
		return
	}

	json.NewEncoder(w).Encode(AndroidActionResponse{Success: true, Output: outStr})
}
