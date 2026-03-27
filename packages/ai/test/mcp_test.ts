import { MCPClientConfig, MCPClientFactory, MCPTransportType, StdioMCPClient } from "@xyxandwxx/mcps";
import fs from "node:fs/promises";
import path from "node:path";


(async () => {
    const configData = JSON.parse(await fs.readFile('./test_data/mcps/mcp.json', 'utf-8'));
    const mcpServers = configData.mcpServers as Record<string, MCPClientConfig>;
    
    for (const [name, config] of Object.entries(mcpServers)) {
        console.log(`Connecting to service: ${name}`);
        
        const client = MCPClientFactory.createClient('D:\\workspace2\\nodejs-projects\\workflows\\packages\\ai\\test_data\\mcps\\bing-cn-mcp-server', config);
        await client.connect();
        console.log('Connected to MCP server');
        const tools = await client.listTools();
        console.log('Available tools:', tools);
        await client.disconnect();
    }
    
})()
