package utils

import (
	"bytes"
	"fmt"
	"net/http"
	"strings"
)

// maxHTMLBufferSize 缓冲 HTML 响应体的最大字节数（512KB）
// 超过此大小的响应直接透传，不进行注入
const maxHTMLBufferSize = 512 * 1024

// NewPreviewHandler 创建带 HTML 注入的预览 Handler
// 会拦截 HTML 响应，注入 <base> 标签和路由重写脚本，
// 使前端 SPA 框架（如 React Router）能正确识别应用基路径
//
// innerHandler: 原始的静态文件 handler
// previewId: 预览 ID，用于构建 URL 前缀
func NewPreviewHandler(innerHandler http.Handler, previewId string) http.Handler {
	baseHref := fmt.Sprintf("/pages/%s/", previewId)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		buf := &previewResponseWriter{
			ResponseWriter: w,
			statusCode:     http.StatusOK,
		}

		innerHandler.ServeHTTP(buf, r)

		// 如果已切换到直通模式，无需处理
		if buf.passthrough {
			return
		}

		contentType := w.Header().Get("Content-Type")
		if strings.Contains(contentType, "text/html") && buf.body.Len() > 0 {
			// 响应体过大，直接透传不注入
			if buf.body.Len() > maxHTMLBufferSize {
				w.WriteHeader(buf.statusCode)
				w.Write(buf.body.Bytes())
				return
			}
			modified := injectBaseTag(buf.body.String(), baseHref)
			w.Header().Set("Content-Length", fmt.Sprintf("%d", len(modified)))
			w.WriteHeader(buf.statusCode)
			w.Write([]byte(modified))
		} else {
			// 非 HTML 响应，原样写回
			if buf.statusCode != http.StatusOK {
				w.WriteHeader(buf.statusCode)
			}
			w.Write(buf.body.Bytes())
		}
	})
}

// previewResponseWriter 缓冲 HTTP 响应，用于拦截并修改响应内容
type previewResponseWriter struct {
	http.ResponseWriter
	statusCode  int
	body        bytes.Buffer
	passthrough bool // 已切换到直通模式，直接写入真实 writer
}

// WriteHeader 记录状态码（不立即写入真实 ResponseWriter）
func (pw *previewResponseWriter) WriteHeader(code int) {
	pw.statusCode = code
}

// Write 将内容写入缓冲区（不写入真实 ResponseWriter）
// 如果缓冲区超过限制，切换到直通模式
func (pw *previewResponseWriter) Write(b []byte) (int, error) {
	if pw.passthrough {
		return pw.ResponseWriter.Write(b)
	}

	n, err := pw.body.Write(b)

	// 缓冲区超过限制，切换到直通模式：先刷缓冲区，后续直接写
	if pw.body.Len() > maxHTMLBufferSize && !pw.passthrough {
		pw.passthrough = true
		if pw.statusCode != http.StatusOK {
			pw.ResponseWriter.WriteHeader(pw.statusCode)
		}
		pw.ResponseWriter.Write(pw.body.Bytes())
		pw.body.Reset()
	}

	return n, err
}

// injectBaseTag 在 HTML 的 <head> 标签后注入 <base> 标签和路由重写脚本
// <base> 标签用于相对资源路径解析
// 路由重写脚本用于在 SPA 框架启动前，将浏览器 URL 从 /pages/<previewId>/xxx 重写为 /xxx，
// 使 React Router 等客户端路由能正确匹配
func injectBaseTag(html string, baseHref string) string {
	// 路由重写脚本：在 SPA 框架读取 window.location 之前，去掉 /pages/<previewId> 前缀
	rewriteScript := fmt.Sprintf(`<script>
  (function() {
    var prefix = '%s';
    var path = window.location.pathname;
    if (path.indexOf(prefix) === 0) {
      var rest = path.substring(prefix.length) || '';
      var hash = window.location.hash || '';
      var search = window.location.search || '';
      history.replaceState(null, '', '/' + rest + search + hash);
    }
  })();
</script>`, baseHref)

	// 尝试小写 <head>
	if before, after, found := strings.Cut(html, "<head>"); found {
		return before + "<head>\n  <base href=\"" + baseHref + "\">\n  " + rewriteScript + "\n" + after
	}

	// 尝试大写 <HEAD>
	if before, after, found := strings.Cut(html, "<HEAD>"); found {
		return before + "<HEAD>\n  <base href=\"" + baseHref + "\">\n  " + rewriteScript + "\n" + after
	}

	// 没找到 <head> 标签，返回原文
	return html
}
