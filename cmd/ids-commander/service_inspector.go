package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type inspectorTarget struct {
	Host      string
	StatsPort string
	BaseURL   string
}

func resolveInspectorTarget(serviceName, env string) (*inspectorTarget, error) {
	if strings.TrimSpace(serviceName) == "" {
		return nil, fmt.Errorf("service_name is required")
	}
	if env == "" {
		env = "Development"
	}

	metricsMu.RLock()
	envMetrics := globalMetrics[env]
	metric, ok := envMetrics[serviceName]
	metricsMu.RUnlock()

	if !ok || metric.StatsPort == "" || metric.StatsPort == "N/A" {
		return nil, fmt.Errorf("service %q has no active stats_port in %s", serviceName, env)
	}

	s := loadSettings()
	ws := s.GetActiveWorkspace()
	var agentURL string
	switch env {
	case "Development":
		if ws != nil && ws.DevAgentURL != "" {
			agentURL = ws.DevAgentURL
		} else {
			agentURL = s.DevAgentURL
		}
	case "Staging":
		if ws != nil && ws.StgAgentURL != "" {
			agentURL = ws.StgAgentURL
		} else {
			agentURL = s.StgAgentURL
		}
	case "Production":
		if ws != nil && ws.ProdAgentURL != "" {
			agentURL = ws.ProdAgentURL
		} else {
			agentURL = s.ProdAgentURL
		}
	default:
		return nil, fmt.Errorf("unsupported environment: %s", env)
	}

	host := "localhost"
	if agentURL != "" {
		parsed, err := url.Parse(agentURL)
		if err != nil || parsed.Hostname() == "" {
			return nil, fmt.Errorf("invalid agent URL for %s", env)
		}
		host = parsed.Hostname()
	}

	return &inspectorTarget{
		Host:      host,
		StatsPort: metric.StatsPort,
		BaseURL:   fmt.Sprintf("http://%s:%s", host, metric.StatsPort),
	}, nil
}

func fetchUpstream(ctx context.Context, targetURL string, timeout time.Duration) (int, []byte, string, error) {
	reqCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, targetURL, nil)
	if err != nil {
		return 0, nil, "", err
	}

	client := &http.Client{Timeout: timeout}
	resp, err := client.Do(req)
	if err != nil {
		return 0, nil, "", err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 8*1024*1024))
	if err != nil {
		return resp.StatusCode, nil, "", err
	}
	return resp.StatusCode, body, resp.Header.Get("Content-Type"), nil
}

func serviceInspectorLogsHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	serviceName := r.PathValue("service_name")
	env := r.URL.Query().Get("env")
	target, err := resolveInspectorTarget(serviceName, env)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, err.Error())
		return
	}

	file := r.URL.Query().Get("file")
	if file == "" {
		file = "logs/app.log"
	}
	linesStr := r.URL.Query().Get("lines")
	lines := 200
	if linesStr != "" {
		parsedLines, convErr := strconv.Atoi(linesStr)
		if convErr != nil || parsedLines < 1 || parsedLines > 2000 {
			writeJSONError(w, http.StatusBadRequest, "lines must be between 1 and 2000")
			return
		}
		lines = parsedLines
	}
	query := r.URL.Query().Get("query")
	level := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("level")))
	if level != "" && level != "ALL" && level != "DEBUG" && level != "INFO" && level != "WARN" && level != "ERROR" {
		writeJSONError(w, http.StatusBadRequest, "level must be DEBUG, INFO, WARN, or ERROR")
		return
	}

	upstreamLines := lines
	if level != "" && level != "ALL" && upstreamLines < 2000 {
		upstreamLines = 2000
	}

	params := url.Values{}
	params.Set("file", file)
	params.Set("limit", strconv.Itoa(upstreamLines))
	if query != "" {
		params.Set("q", query)
	}

	upstreamURL := fmt.Sprintf("%s/api/logs?%s", target.BaseURL, params.Encode())
	statusCode, body, _, err := fetchUpstream(r.Context(), upstreamURL, 10*time.Second)
	if err != nil {
		writeJSONError(w, http.StatusBadGateway, fmt.Sprintf("failed to fetch logs: %v", err))
		return
	}
	if statusCode >= 400 {
		writeJSONError(w, statusCode, fmt.Sprintf("upstream returned status %d", statusCode))
		return
	}

	// If default file had no content but upstream returned available files, retry with first available file
	var parsedResp map[string]interface{}
	if err := json.Unmarshal(body, &parsedResp); err == nil {
		if filesRaw, ok := parsedResp["files"].([]interface{}); ok && len(filesRaw) > 0 && r.URL.Query().Get("file") == "" {
			if firstFile, ok := filesRaw[0].(string); ok && firstFile != "" && firstFile != file {
				params.Set("file", firstFile)
				retryURL := fmt.Sprintf("%s/api/logs?%s", target.BaseURL, params.Encode())
				if rStatus, rBody, _, rErr := fetchUpstream(r.Context(), retryURL, 10*time.Second); rErr == nil && rStatus < 400 {
					body = rBody
					_ = json.Unmarshal(body, &parsedResp)
				}
			}
		}

		if level != "" && level != "ALL" && parsedResp != nil {
			if contentRaw, ok := parsedResp["content"].([]interface{}); ok {
				filtered := make([]interface{}, 0)
				for _, item := range contentRaw {
					entryMap, ok := item.(map[string]interface{})
					if !ok {
						continue
					}
					lineStr, _ := entryMap["content"].(string)
					if matchesLogLevel(lineStr, level) {
						filtered = append(filtered, item)
					}
				}
				if len(filtered) > lines {
					filtered = filtered[len(filtered)-lines:]
				}
				parsedResp["content"] = filtered
				parsedResp["filteredLines"] = len(filtered)
				if reEncoded, encErr := json.Marshal(parsedResp); encErr == nil {
					body = reEncoded
				}
			}
		}
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
}

func matchesLogLevel(line, targetLevel string) bool {
	trimmed := strings.TrimSpace(line)
	if strings.HasPrefix(trimmed, "{") {
		var obj map[string]interface{}
		if err := json.Unmarshal([]byte(trimmed), &obj); err == nil {
			for _, key := range []string{"L", "level", "severity"} {
				if val, ok := obj[key].(string); ok {
					return strings.EqualFold(strings.TrimSpace(val), targetLevel)
				}
			}
			return false
		}
	}
	upper := strings.ToUpper(trimmed)
	return strings.Contains(upper, "["+targetLevel+"]") ||
		strings.Contains(upper, " "+targetLevel+" ") ||
		strings.HasPrefix(upper, targetLevel+" ")
}

func serviceInspectorStatsHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	serviceName := r.PathValue("service_name")
	env := r.URL.Query().Get("env")
	target, err := resolveInspectorTarget(serviceName, env)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, err.Error())
		return
	}

	upstreamURL := fmt.Sprintf("%s/api/stats", target.BaseURL)
	statusCode, body, _, err := fetchUpstream(r.Context(), upstreamURL, 10*time.Second)
	if err != nil {
		writeJSONError(w, http.StatusBadGateway, fmt.Sprintf("failed to fetch stats: %v", err))
		return
	}
	if statusCode >= 400 {
		writeJSONError(w, statusCode, fmt.Sprintf("upstream returned status %d", statusCode))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
}

func serviceInspectorPprofHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	serviceName := r.PathValue("service_name")
	env := r.URL.Query().Get("env")
	target, err := resolveInspectorTarget(serviceName, env)
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, err.Error())
		return
	}

	profileType := r.URL.Query().Get("profile_type")
	if profileType == "" {
		profileType = "goroutine"
	}

	debugLevel := r.URL.Query().Get("debug")
	if debugLevel != "2" {
		debugLevel = "1"
	}

	timeout := 10 * time.Second
	var upstreamPath string
	switch profileType {
	case "index":
		upstreamPath = "/debug/pprof/"
	case "goroutine":
		upstreamPath = fmt.Sprintf("/debug/pprof/goroutine?debug=%s", debugLevel)
	case "heap":
		upstreamPath = "/debug/pprof/heap?debug=1"
	case "allocs":
		upstreamPath = "/debug/pprof/allocs?debug=1"
	case "block":
		upstreamPath = "/debug/pprof/block?debug=1"
	case "mutex":
		upstreamPath = "/debug/pprof/mutex?debug=1"
	case "threadcreate":
		upstreamPath = "/debug/pprof/threadcreate?debug=1"
	case "cmdline":
		upstreamPath = "/debug/pprof/cmdline"
	case "cpu":
		seconds := 5
		if secStr := r.URL.Query().Get("seconds"); secStr != "" {
			if parsed, convErr := strconv.Atoi(secStr); convErr == nil && parsed >= 1 && parsed <= 30 {
				seconds = parsed
			}
		}
		timeout = time.Duration(seconds+5) * time.Second
		upstreamPath = fmt.Sprintf("/debug/pprof/profile?seconds=%d", seconds)
	default:
		writeJSONError(w, http.StatusBadRequest, fmt.Sprintf("unsupported profile_type: %s", profileType))
		return
	}

	upstreamURL := fmt.Sprintf("%s%s", target.BaseURL, upstreamPath)
	statusCode, body, contentType, err := fetchUpstream(r.Context(), upstreamURL, timeout)
	if err != nil {
		writeJSONError(w, http.StatusBadGateway, fmt.Sprintf("failed to fetch pprof: %v", err))
		return
	}
	if statusCode >= 400 {
		writeJSONError(w, statusCode, fmt.Sprintf("upstream returned status %d", statusCode))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"profile_type": profileType,
		"content_type": contentType,
		"content":      string(body),
	})
}
