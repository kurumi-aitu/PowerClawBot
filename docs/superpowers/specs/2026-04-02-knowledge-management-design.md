---
name: Knowledge Management Feature Design
description: Design specification for knowledge base management UI and API
type: feature
date: 2026-04-02
---

# Knowledge Management Feature Design

## Overview

Implement a knowledge base management feature for the Power Claw Bot application. This feature provides a single-page UI for managing AI model knowledge, including creating, editing, deleting, searching, and importing knowledge entries. The backend leverages existing `IKnowledgeManager` service for automatic content slicing and vector embedding.

## Scope

### In Scope
- Knowledge CRUD operations (Create, Read, Update, Delete)
- Multiple import methods (manual creation, URL import, file upload)
- Search and tag-based filtering
- Related knowledge suggestions based on shared tags
- Export knowledge to JSON format
- Markdown content editing with live preview

### Out of Scope (Future Iterations)
- Version control and history tracking
- Complex knowledge graph visualization (using simplified related knowledge instead)
- Multi-level category tree (using flat list with tag filtering)
- Knowledge usage statistics

## Requirements Summary

Based on `packages/web-ui/historys/commit_6.md`:
- Support knowledge creation with name, description, tags, and document URL/content
- Support importing from files (CSV, JSON, MD, TXT, PDF) and URLs
- Tag-based organization and filtering
- Search functionality (keyword and semantic)
- Export to JSON
- Related knowledge visualization (simplified - shared tags)
- Markdown editor for content

## Architecture

### Frontend Architecture

**New Route:**
- Path: `/knowledge`
- Component: `packages/web-ui/src/views/Knowledge/index.vue`
- Menu integration: Add to MainLayout sidebar with icon

**Component Structure:**
```
views/Knowledge/
├── index.vue                    # Main page (list + filters + operations)
└── components/
    ├── KnowledgeCard.vue        # Knowledge card display
    ├── KnowledgeEditor.vue      # Edit drawer (70% width)
    ├── ImportDialog.vue         # Import dialog (URL/File)
    └── TagFilter.vue            # Tag filter panel
```

**State Management:**
- New Pinia store: `stores/knowledge.ts`
- State: knowledges list, selected item, loading, search query, selected tags
- Actions: CRUD operations, import, export, search
- Getters: filtered list, tag counts, related knowledge

**API Layer:**
- New API module: `api/knowledge.ts`
- Wraps backend REST API calls

### Backend Architecture

**New Route File:**
- `packages/gateway/src/routes/knowledge.ts`
- Register in `routes/index.ts`

**API Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/knowledge` | List all knowledge (with optional search query) |
| POST | `/api/knowledge` | Create new knowledge |
| GET | `/api/knowledge/:id` | Get knowledge by ID |
| PUT | `/api/knowledge/:id` | Update knowledge |
| DELETE | `/api/knowledge/:id` | Delete knowledge |
| POST | `/api/knowledge/import` | Import from URL/file |
| GET | `/api/knowledge/export` | Export knowledge to JSON |
| GET | `/api/knowledge/search` | Semantic search (returns slices) |

**Service Integration:**
- Use `standaloneService.getService('IKnowledgeManager')` to access knowledge service
- The service already implements automatic content slicing and embedding

**File Storage:**
- Uploaded files stored in `{rootDir}/knowledge-files/`
- Filename: UUID to avoid conflicts
- documentUrl stores relative path

### Data Model Enhancement

**Extended IKnowledgeMate Interface:**

Add new field to distinguish document URL type:

```typescript
export interface IKnowledgeMate {
    id: string;
    name: string;
    description: string;
    tags: string[];
    createdAt: number;
    updatedAt: number;
    documentUrl: string;

    /**
     * Document type discriminator
     * - 'url': documentUrl is a web URL
     * - 'file': documentUrl is a local file path
     * - 'text': documentUrl stores inline Markdown content
     */
    documentType: 'url' | 'file' | 'text';
}
```

**Usage:**
- Manual creation: `documentType: 'text'`, documentUrl contains Markdown content
- URL import: `documentType: 'url'`, documentUrl contains original URL
- File upload: `documentType: 'file'`, documentUrl contains file path

## UI Design

### Main Page Layout (Single Page Design - Method A)

**Top Bar:**
- Left: Page title "知识库管理"
- Center: Search input (real-time search by name/description/content)
- Right: Action buttons
  - "新建知识" (primary button)
  - "导入" (dropdown: From URL / From File / Batch Import)
  - "导出" (export to JSON)

**Content Area (Two-column):**

**Left Sidebar (200-250px):**
- Tag filter panel (`TagFilter.vue`)
  - "All Knowledge" option (shows total count)
  - Tag list with usage count badges
  - Multi-select support (AND logic)
  - "Clear Filters" button at bottom

**Right Content (Remaining space):**
- Knowledge card grid (`KnowledgeCard.vue`)
  - Responsive grid (auto-adjust columns based on width)
  - Card content:
    - Title (name)
    - Description snippet (truncated)
    - Tag badges (colored)
    - Created/Updated time (relative format: "2 hours ago")
    - Action buttons (View, Edit, Delete)
  - Empty state: Guide image + "Create First Knowledge" button
  - Loading state: Skeleton screens

### Knowledge Editor (Drawer Component)

**Trigger:** Click card or "Edit" button → Opens right drawer (70% width)

**Drawer Structure:**
- **Header:** Title input field
- **Tabs:** Three tabs
  1. **Basic Info:**
     - Description textarea
     - Tags selector (multi-select with create new)
     - Document URL input (for reference)
     - Document Type selector (url/file/text)

  2. **Content Editor:**
     - MarkdownEditor component (reuse existing)
     - Live preview pane
     - Only editable when documentType is 'text'

  3. **Related Knowledge:**
     - List of knowledge sharing same tags
     - Click to navigate to that knowledge
     - Empty state if no matches

- **Footer:** Save / Cancel buttons

### Import Dialog

**Dialog Types:**

**1. From URL:**
- Input: URL text field
- Validation: URL format check
- Backend fetches content and calls `addKnowledge()`

**2. From File:**
- Upload component (el-upload)
- Accepted formats: `.md`, `.txt`, `.pdf`, `.json`
- Max size: 10MB
- Backend parses file and calls `addKnowledge()`

**3. Batch Import:**
- Upload JSON file (exported format)
- Creates multiple knowledge entries

## Data Flow

### Frontend State (Pinia Store)

```typescript
interface KnowledgeState {
  knowledges: IKnowledgeMate[]
  selectedKnowledge: IKnowledgeMate | null
  loading: boolean
  searchQuery: string
  selectedTags: string[]
  allTags: string[]  // Extracted from knowledges
}

// Actions
- fetchKnowledges(): Promise<void>
- createKnowledge(data: Partial<IKnowledgeMate>): Promise<IKnowledgeMate>
- updateKnowledge(id: string, data: Partial<IKnowledgeMate>): Promise<IKnowledgeMate>
- deleteKnowledge(id: string): Promise<void>
- searchKnowledges(query: string): Promise<void>
- importFromUrl(url: string): Promise<IKnowledgeMate>
- importFromFile(file: File): Promise<IKnowledgeMate>
- exportKnowledges(ids?: string[]): Promise<void>

// Getters
- filteredKnowledges: IKnowledgeMate[]  // Filter by search + tags
- tagCounts: Record<string, number>     // Count knowledge per tag
- relatedKnowledges: (id: string) => IKnowledgeMate[]  // Same tags
```

### Backend API Details

**GET /api/knowledge**
- Query params: `?search=keyword` (optional)
- Response: `{ success: true, data: IKnowledgeMate[] }`
- Implementation: Call `knowledgeManager.listKnowledge()`

**POST /api/knowledge**
- Body: `{ name, description, tags, documentUrl, documentType, content? }`
- Response: `{ success: true, data: IKnowledgeMate }`
- Implementation: Call `knowledgeManager.addKnowledge()`
- Note: If `content` provided and `documentType='text'`, store content in documentUrl

**PUT /api/knowledge/:id**
- Body: Partial `IKnowledgeMate`
- Response: `{ success: true, data: IKnowledgeMate }`
- Implementation: Call `knowledgeManager.updateKnowledge()`

**DELETE /api/knowledge/:id**
- Response: `{ success: true }`
- Implementation: Call `knowledgeManager.deleteKnowledge(id)`

**POST /api/knowledge/import**
- Body: `{ type: 'url' | 'file', source: string | FormData, options? }`
- Response: `{ success: true, data: IKnowledgeMate | IKnowledgeMate[] }`
- Implementation:
  - Type 'url': Fetch URL content using node-fetch/axios
  - Type 'file': Parse uploaded file (multer middleware)
    - `.md` / `.txt`: Read as text
    - `.pdf`: Use pdf-parse library
    - `.json`: Parse and batch import
  - Call `addKnowledge()` for each entry

**GET /api/knowledge/export**
- Query: `?ids=id1,id2` (optional, empty = export all)
- Response: JSON file download
- Implementation: Call `listKnowledge()` and format as downloadable JSON

**GET /api/knowledge/search?q=query**
- Query: `?q=search_text`
- Response: `{ success: true, data: IKnowledgeMateSlice[] }`
- Implementation: Call `knowledgeManager.queryKnowledges(query)`
- Returns semantic search results (slices with confidence scores)

## Error Handling

### Frontend

**Network Errors:**
- Use Element Plus `ElMessage` for error notifications
- Auto-refresh list after critical operation failures (delete, import)
- Timeout settings:
  - Import operations: 30s timeout
  - Other operations: 10s timeout

**Input Validation:**
- Required fields: name (non-empty)
- Content required when documentType is 'text'
- Tag format: alphanumeric, Chinese, underscore, hyphen only
- URL validation when documentType is 'url'
- File size limit: 10MB maximum

**Loading States:**
- List loading: Skeleton screens
- Button operations: Loading state, prevent double-click
- Long operations (large file import): Progress indication

### Backend

**Parameter Validation:**
- Use `express-validator` for request validation
- Standard error format: `{ success: false, error: string, code?: string }`

**Business Errors:**
- 404: Knowledge not found
- 409: Duplicate name conflict
- 400: File parsing failed (with reason)
- 502: URL fetch failed (network issue)

**Exception Handling:**
- All routes wrapped in try-catch
- Catch exceptions from IKnowledgeManager methods
- Log errors for debugging

### Edge Cases

**Empty States:**
- No knowledge: Guide + "Create First Knowledge" button
- Search no results: "No matching knowledge found"
- Tag filter no results: "Adjust filter criteria"

**Concurrent Operations:**
- Edit conflicts: Last save wins (no conflict resolution in v1)
- Delete conflicts: Rely on backend error response

**Special Content:**
- Long text: Store full content, display first 200 chars in card
- Many tags: Card shows max 5 tags, others as "+N"
- Empty description: Display "暂无描述"

## Technical Implementation Details

### Frontend Dependencies

**No new dependencies required:**
- Vue 3 (existing)
- Element Plus (existing)
- Pinia (existing)
- MarkdownEditor component (existing)

### Backend Dependencies

**New dependencies needed:**
- `express-validator` - Request validation
- `multer` - File upload middleware
- `node-fetch` or `axios` - URL content fetching
- `pdf-parse` - PDF file parsing (optional)

### Key Component Implementation

**KnowledgeCard.vue:**
- Use `el-card` with hover effects
- Action buttons with `el-icon`
- Tag display with `el-tag` (random colors per tag)
- Relative time display (e.g., "2 hours ago")

**KnowledgeEditor.vue:**
- `el-drawer` with `placement="right"`, `size="70%"`
- `el-tabs` for three sections
- Reuse existing `MarkdownEditor` component
- Tag input: `el-select` with `mode="tags"`, allow-create
- Form validation: `el-form` with rules

**ImportDialog.vue:**
- `el-dialog` wrapper
- `el-radio-group` to switch import type
- URL import: `el-input` with validation
- File import: `el-upload` with `accept=".md,.txt,.pdf,.json"`

**TagFilter.vue:**
- `el-checkbox-group` for multi-select
- Badge showing usage count per tag
- Collapse/expand for many tags

### Backend Implementation

**File Structure:**
```
packages/gateway/src/
├── routes/
│   ├── knowledge.ts           # New route
│   └── index.ts               # Register route
└── utils/
    ├── fileParser.ts          # File parsing utilities
    └── urlFetcher.ts          # URL content fetching
```

**knowledge.ts Key Points:**
- Get IKnowledgeManager from standaloneService
- Use `express.Router()` for routes
- POST /import uses multer middleware for file uploads
- URL fetching: Add User-Agent header, handle redirects
- File parsing:
  - `.md` / `.txt`: Direct read
  - `.pdf`: Use pdf-parse library
  - `.json`: Parse and validate structure

**File Upload Storage:**
- Save to `{rootDir}/knowledge-files/` directory
- UUID-based filenames
- documentUrl stores relative path

### Internationalization

**New Translation Keys (add to locales):**
```json
{
  "menu.knowledge": "知识库管理",
  "knowledge.title": "知识库管理",
  "knowledge.create": "新建知识",
  "knowledge.import": "导入",
  "knowledge.export": "导出",
  "knowledge.search": "搜索知识...",
  "knowledge.emptyState": "暂无知识，点击新建",
  "knowledge.name": "知识名称",
  "knowledge.description": "描述",
  "knowledge.tags": "标签",
  "knowledge.documentUrl": "文档URL",
  "knowledge.content": "内容",
  "knowledge.basicInfo": "基本信息",
  "knowledge.contentEditor": "内容编辑",
  "knowledge.relatedKnowledge": "相关知识",
  "knowledge.importFromUrl": "从URL导入",
  "knowledge.importFromFile": "从文件导入",
  "knowledge.deleteConfirm": "确定删除该知识？",
  "knowledge.deleteSuccess": "删除成功",
  "knowledge.saveSuccess": "保存成功",
  "knowledge.importSuccess": "导入成功"
}
```

## Testing Strategy

### Frontend Testing
- Component unit tests (Vitest)
- Store action tests
- API mock tests
- E2E tests for critical flows (create, edit, delete)

### Backend Testing
- Route endpoint tests
- File parsing tests
- URL fetching tests (mock external requests)
- IKnowledgeManager integration tests

## Performance Considerations

### Frontend Optimization
- Virtual scrolling for large knowledge lists (if needed)
- Debounced search input (300ms)
- Lazy load Drawer content
- Cache tag list computation

### Backend Optimization
- Use existing database indexes (via IKnowledgeManager)
- Stream large file uploads
- Cache frequently accessed knowledge
- Batch operations for export

## Implementation Order

1. **Backend Foundation:**
   - Add `documentType` field to IKnowledgeMate interface
   - Implement knowledge.ts routes
   - Add file upload and parsing utilities
   - Test with Postman/curl

2. **Frontend Foundation:**
   - Add route and menu item
   - Implement Pinia store
   - Create API client

3. **Core UI:**
   - Main page layout (Knowledge/index.vue)
   - KnowledgeCard component
   - KnowledgeEditor Drawer
   - Basic CRUD operations

4. **Advanced Features:**
   - TagFilter component
   - Search functionality
   - Import/Export dialogs
   - Related knowledge display

5. **Polish:**
   - Error handling
   - Loading states
   - Empty states
   - Internationalization
   - Testing

## Success Criteria

- [ ] Users can create knowledge manually with Markdown editor
- [ ] Users can import knowledge from URLs and files
- [ ] Users can search and filter knowledge by tags
- [ ] Users can edit and delete knowledge
- [ ] Users can export knowledge to JSON
- [ ] Users can see related knowledge based on shared tags
- [ ] All operations show appropriate loading and error states
- [ ] UI is responsive and follows existing design patterns
- [ ] Backend properly integrates with IKnowledgeManager service
