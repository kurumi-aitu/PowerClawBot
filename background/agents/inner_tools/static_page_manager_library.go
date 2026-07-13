package inner_tools

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"strings"
)

// NewStaticPageManagerLibrary 创建静态页面管理工具库
func NewStaticPageManagerLibrary(pageRouterManager interfaces.IPageRouterManager) interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 4)
	handlers := make(map[string]ToolHandler)

	// 1. 添加静态页面
	tools = append(tools, makeTool(
		"addStaticPage",
		"添加或更新一个静态页面路由，页面内容会从指定目录提供",
		[]messages.IParamInfo{
			{Name: "pageId", Type: "string", Description: "页面唯一标识（如 xieyx1231231231231）", Required: true},
			{Name: "dir", Type: "string", Description: "静态文件所在的绝对路径目录", Required: true},
			{Name: "name", Type: "string", Description: "页面名称/标题", Required: true},
			{Name: "title", Type: "string", Description: "页面副标题（可选）", Required: false},
		}, nil,
	))
	handlers["addStaticPage"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		pageId, _, err := GetArg[string](args, "pageId", true, "")
		if err != nil {
			return nil, err
		}
		pageId = strings.TrimSpace(pageId)
		dir, _, err := GetArg[string](args, "dir", true, "")
		if err != nil {
			return nil, err
		}
		name, _, err := GetArg[string](args, "name", true, "")
		if err != nil {
			return nil, err
		}
		name = strings.TrimSpace(name)
		title, _, _ := GetArg[string](args, "title", false, "")
		title = strings.TrimSpace(title)

		if pageId == "" {
			return nil, fmt.Errorf("页面ID(pageId)不能为空")
		}
		if dir == "" {
			return nil, fmt.Errorf("目录路径(dir)不能为空")
		}
		if name == "" {
			return nil, fmt.Errorf("页面名称(name)不能为空")
		}

		pageConfig, err := pageRouterManager.SetPage(pageId, interfaces.ICustomPageConfig{
			Name:  name,
			Title: title,
			Dir:   dir,
		})
		if err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success": true,
			"message": fmt.Sprintf("静态页面 '%s' 已添加/更新，访问地址: %s", pageId, pageConfig.UrlPath),
			"page":    map[string]interface{}{"pageId": pageId, "name": pageConfig.Name, "urlPath": pageConfig.UrlPath},
		}, nil
	}

	// 2. 移除静态页面
	tools = append(tools, makeTool(
		"removeStaticPage",
		"移除一个静态页面路由",
		[]messages.IParamInfo{
			{Name: "pageId", Type: "string", Description: "要移除的页面唯一标识", Required: true},
		}, nil,
	))
	handlers["removeStaticPage"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		pageId, _, err := GetArg[string](args, "pageId", true, "")
		if err != nil {
			return nil, err
		}
		pageId = strings.TrimSpace(pageId)
		if pageId == "" {
			return nil, fmt.Errorf("页面ID(pageId)不能为空")
		}

		page, err := pageRouterManager.GetPage(pageId)
		if err != nil || page == nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("页面 '%s' 不存在", pageId)}, nil
		}

		if err := pageRouterManager.RemovePage(pageId); err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":     true,
			"message":     fmt.Sprintf("静态页面 '%s' 已移除", pageId),
			"removedPage": page,
		}, nil
	}

	// 3. 列出所有静态页面
	tools = append(tools, makeTool(
		"listStaticPages",
		"列出所有已配置的静态页面",
		[]messages.IParamInfo{}, nil,
	))
	handlers["listStaticPages"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		pages := pageRouterManager.GetPages()
		pageList := make([]map[string]interface{}, 0, len(pages))
		for pageId, config := range pages {
			pageList = append(pageList, map[string]interface{}{
				"pageId":  pageId,
				"name":    config.Name,
				"title":   config.Title,
				"dir":     config.Dir,
				"urlPath": config.UrlPath,
			})
		}
		return map[string]interface{}{
			"success": true,
			"count":   len(pageList),
			"pages":   pageList,
			"message": fmt.Sprintf("共找到 %d 个静态页面配置", len(pageList)),
		}, nil
	}

	// 4. 重新加载静态页面配置
	tools = append(tools, makeTool(
		"reloadStaticPages",
		"重新加载静态页面配置文件（从 index.json 刷新到内存）",
		[]messages.IParamInfo{}, nil,
	))
	handlers["reloadStaticPages"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		if err := pageRouterManager.ReloadPages(); err != nil {
			return nil, err
		}
		pages := pageRouterManager.GetPages()
		pageIds := make([]string, 0, len(pages))
		for id := range pages {
			pageIds = append(pageIds, id)
		}
		return map[string]interface{}{
			"success": true,
			"count":   len(pageIds),
			"pages":   pageIds,
			"message": fmt.Sprintf("静态页面配置已重新加载，共 %d 个页面", len(pageIds)),
		}, nil
	}

	lib := NewSimpleToolsLibrary(ToolLibraryIdStaticPage, "staticPageManagerLibrary", "提供静态页面路由的动态管理，包括添加、删除、列出和重载静态页面", tools, handlers)
	for i := range lib.tools {
		lib.tools[i].ToolLibrary = lib
	}
	return lib
}
