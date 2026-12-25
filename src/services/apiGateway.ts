import { matchScenarioForCommand, WorkflowScenario } from '../data/scenarios';
import { ConnectionState, ExecutionEvent } from '../types/milvita';

/**
 * Integration Adapter Layer
 * Target production architecture:
 * Frontend -> API Gateway -> Make -> Airtable / Shopify / AI Agents
 *
 * Prototype runs in explicit DEMO mode without exposing API keys or backend secrets.
 * Prepared for WebSocket / Server-Sent Events (SSE) execution streaming.
 */

export interface GatewayConfig {
  mode: 'DEMO' | 'REST_GATEWAY';
  gatewayBaseUrl: string;
  transport: 'SIMULATED_EVENT_BUS' | 'SSE' | 'WEBSOCKET';
}

export interface DispatchCommandResponse {
  executionId: string;
  acceptedAt: string;
  mode: 'DEMO' | 'REST_GATEWAY';
  scenario: WorkflowScenario;
}

export type ExecutionStreamSubscriber = (event: ExecutionEvent) => void;

class MilvitaApiGatewayAdapter {
  private config: GatewayConfig = {
    mode: 'DEMO',
    gatewayBaseUrl: '/api/v1/commander', // Placeholder endpoint for future API Gateway
    transport: 'SIMULATED_EVENT_BUS',
  };

  getConfig(): GatewayConfig {
    return { ...this.config };
  }

  setTransport(transport: GatewayConfig['transport']): void {
    this.config.transport = transport;
  }

  /**
   * Dispatches a natural language command to the Orchestrator.
   * In production, this sends POST /api/v1/commander/execute via API Gateway -> Make.
   */
  async dispatchCommand(command: string): Promise<DispatchCommandResponse> {
    const scenario = matchScenarioForCommand(command);
    const executionId = `EXE-${new Date().getFullYear()}-${Math.floor(1050 + Math.random() * 8900)}`;
    const acceptedAt = new Date().toISOString();

    return {
      executionId,
      acceptedAt,
      mode: this.config.mode,
      scenario,
    };
  }

  /**
   * Health probe abstraction for API Gateway, Make, Airtable, and Shopify adapters.
   */
  async probeIntegrations(): Promise<Record<'apiGateway' | 'make' | 'airtable' | 'shopify', ConnectionState>> {
    return {
      apiGateway: 'DEMO',
      make: 'OFFLINE',
      airtable: 'DEMO',
      shopify: 'DEMO',
    };
  }
}

export const apiGateway = new MilvitaApiGatewayAdapter();
