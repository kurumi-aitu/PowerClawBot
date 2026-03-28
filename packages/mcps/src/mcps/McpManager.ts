


// import * as fs from 'fs';
// import * as path from 'path';
// import { MCPClient, MCPServiceConfig, MCPServiceConfigFile, MCPTool, MCPResource, MCPResourceContent } from './types';
// import { MCPClientFactory } from './MCPClientFactory';

// export class McpManager {
//     private clients: Map<string, MCPClient> = new Map();
//     private config: MCPServiceConfigFile | null = null;

//     async loadConfig(configPath?: string): Promise<void> {
//         const defaultPath = path.join(process.cwd(), 'mcpService.json');
//         const filePath = configPath || defaultPath;

//         if (!fs.existsSync(filePath)) {
//             throw new Error(`MCP service config file not found: ${filePath}`);
//         }

//         const fileContent = fs.readFileSync(filePath, 'utf-8');
//         this.config = JSON.parse(fileContent) as MCPServiceConfigFile;
//     }

//     getConfig(): MCPServiceConfigFile | null {
//         return this.config;
//     }

//     getEnabledServices(): MCPServiceConfig[] {
//         if (!this.config) {
//             return [];
//         }
//         return this.config.services.filter(service => service.enabled);
//     }

//     async connectService(serviceName: string): Promise<void> {
//         if (!this.config) {
//             throw new Error('Configuration not loaded. Call loadConfig() first.');
//         }

//         const serviceConfig = this.config.services.find(s => s.name === serviceName);
//         if (!serviceConfig) {
//             throw new Error(`Service not found: ${serviceName}`);
//         }

//         if (!serviceConfig.enabled) {
//             throw new Error(`Service is disabled: ${serviceName}`);
//         }

//         if (this.clients.has(serviceName)) {
//             throw new Error(`Service already connected: ${serviceName}`);
//         }

//         const client = MCPClientFactory.createClient(process.cwd(), serviceConfig);
//         await client.connect();
//         this.clients.set(serviceName, client);
//     }

//     async connectAllEnabledServices(): Promise<void> {
//         const enabledServices = this.getEnabledServices();
//         for (const service of enabledServices) {
//             try {
//                 await this.connectService(service.name);
//             } catch (error) {
//                 console.error(`Failed to connect service ${service.name}:`, error);
//             }
//         }
//     }

//     async disconnectService(serviceName: string): Promise<void> {
//         const client = this.clients.get(serviceName);
//         if (!client) {
//             throw new Error(`Service not connected: ${serviceName}`);
//         }

//         await client.disconnect();
//         this.clients.delete(serviceName);
//     }

//     async disconnectAllServices(): Promise<void> {
//         const disconnectPromises = Array.from(this.clients.entries()).map(
//             async ([name, client]) => {
//                 try {
//                     await client.disconnect();
//                     this.clients.delete(name);
//                 } catch (error) {
//                     console.error(`Failed to disconnect service ${name}:`, error);
//                 }
//             }
//         );

//         await Promise.all(disconnectPromises);
//     }

//     isServiceConnected(serviceName: string): boolean {
//         const client = this.clients.get(serviceName);
//         return client ? client.isConnected() : false;
//     }

//     getConnectedServices(): string[] {
//         return Array.from(this.clients.keys()).filter(name => this.isServiceConnected(name));
//     }

//     async listTools(serviceName: string): Promise<MCPTool[]> {
//         const client = this.clients.get(serviceName);
//         if (!client) {
//             throw new Error(`Service not connected: ${serviceName}`);
//         }

//         return await client.listTools();
//     }

//     async listAllTools(): Promise<Map<string, MCPTool[]>> {
//         const toolsMap = new Map<string, MCPTool[]>();
        
//         for (const [serviceName, client] of this.clients.entries()) {
//             if (client.isConnected()) {
//                 try {
//                     const tools = await client.listTools();
//                     toolsMap.set(serviceName, tools);
//                 } catch (error) {
//                     console.error(`Failed to list tools for service ${serviceName}:`, error);
//                 }
//             }
//         }

//         return toolsMap;
//     }

//     async callTool(serviceName: string, toolName: string, args: any): Promise<any> {
//         const client = this.clients.get(serviceName);
//         if (!client) {
//             throw new Error(`Service not connected: ${serviceName}`);
//         }

//         return await client.call(toolName, args);
//     }

//     async listResources(serviceName: string): Promise<MCPResource[]> {
//         const client = this.clients.get(serviceName);
//         if (!client) {
//             throw new Error(`Service not connected: ${serviceName}`);
//         }

//         return await client.listResources();
//     }

//     async readResource(serviceName: string, uri: string): Promise<MCPResourceContent> {
//         const client = this.clients.get(serviceName);
//         if (!client) {
//             throw new Error(`Service not connected: ${serviceName}`);
//         }

//         return await client.readResource(uri);
//     }

//     onServiceEvent(serviceName: string, event: string, callback: (...args: any[]) => void): void {
//         const client = this.clients.get(serviceName);
//         if (!client) {
//             throw new Error(`Service not connected: ${serviceName}`);
//         }

//         client.on(event, callback);
//     }

//     offServiceEvent(serviceName: string, event: string, callback: (...args: any[]) => void): void {
//         const client = this.clients.get(serviceName);
//         if (!client) {
//             throw new Error(`Service not connected: ${serviceName}`);
//         }

//         client.off(event, callback);
//     }
// }
