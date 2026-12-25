import React, { useEffect, useRef, useState } from 'react';
import { AgentDetailModal } from './components/agents/AgentDetailModal';
import { AgentsView } from './components/agents/AgentsView';
import { CommandCenterView } from './components/command/CommandCenterView';
import { OfflineIndicator } from './components/common/PWAWidgets';
import { ErpGlobalSearchModal } from './components/erp/ErpGlobalSearchModal';
import { ErpHelpModals } from './components/erp/ErpHelpModals';
import { ErpInspectorPanel } from './components/erp/ErpInspectorPanel';
import { ErpMenuBar } from './components/erp/ErpMenuBar';
import { ErpNotConfiguredView } from './components/erp/ErpNotConfiguredView';
import { ErpStatusBar } from './components/erp/ErpStatusBar';
import { ErpTitleBar } from './components/erp/ErpTitleBar';
import { ErpToolbar } from './components/erp/ErpToolbar';
import { ErpTreeSidebar } from './components/erp/ErpTreeSidebar';
import { OperationalDashboardView } from './components/erp/OperationalDashboardView';
import { ProductCardModal } from './components/erp/ProductCardModal';
import { ProductionCalculatorView } from './components/erp/ProductionCalculatorView';
import { ProductionOrdersView } from './components/erp/ProductionOrdersView';
import { ProductsCatalogView } from './components/erp/ProductsCatalogView';
import { RationLabView } from './components/erp/RationLabView';
import { SupabaseStatusView } from './components/erp/SupabaseStatusView';
import { WarehouseView } from './components/erp/WarehouseView';
import { KnowledgeCenterView } from './components/knowledge/KnowledgeCenterView';
import { ApprovalCenterView } from './components/modules/ApprovalCenterView';
import { ExecutionHistoryView } from './components/modules/ExecutionHistoryView';
import {
  ComplianceView,
  MarketIntelView,
  ProcurementMonView,
  SalesView,
  SuppliersView,
} from './components/modules/OperationsViews';
import { FinanceView } from './components/modules/ProductsFinanceViews';
import { ReportsView } from './components/modules/ReportsView';
import { RoadmapGanttView } from './components/modules/RoadmapGanttView';
import { SettingsView, TasksView } from './components/modules/TasksSettingsViews';
import { DataCenterView } from './components/sheets/DataCenterView';
import { SheetsProcurementView } from './components/sheets/SheetsProcurementView';
import { ALL_ERP_NODES } from './config/erpTree';
import { CommanderProvider, useCommander } from './context/CommanderContext';
import { ErpProvider, useErp } from './context/ErpContext';
import { GoogleSheetsProvider } from './context/GoogleSheetsContext';
import { useErpShortcuts } from './hooks/useErpShortcuts';
import { NavigationProvider } from './hooks/useNavigation';
import type { ModuleId } from './types/milvita';

const MODULE_TO_ERP_NODE: Partial<Record<ModuleId, string>> = ALL_ERP_NODES.reduce(
  (acc, node) => {
    if (node.moduleId && !acc[node.moduleId]) {
      acc[node.moduleId] = node.id;
    }
    return acc;
  },
  {} as Partial<Record<ModuleId, string>>
);

const LegacyModuleRenderer: React.FC<{ moduleId: ModuleId }> = ({ moduleId }) => {
  const { setStatusMetrics, registerToolbar } = useErp();

  useEffect(() => {
    setStatusMetrics({
      selectedRecords: 0,
      activeFilters: 'Widok modułu',
      saveState: 'SAVED',
    });
    return registerToolbar({
      print: () => window.print(),
    });
  }, [moduleId, setStatusMetrics, registerToolbar]);

  switch (moduleId) {
    case 'COMMAND_CENTER':
      return <CommandCenterView />;
    case 'AI_AGENTS':
      return <AgentsView />;
    case 'APPROVAL_CENTER':
      return <ApprovalCenterView />;
    case 'FINANCE':
      return <FinanceView />;
    case 'SUPPLIERS':
      return <SuppliersView />;
    case 'COMPLIANCE':
      return <ComplianceView />;
    case 'MARKET_INTELLIGENCE':
      return <MarketIntelView />;
    case 'SALES':
      return <SalesView />;
    case 'PROCUREMENT_MON':
      return <ProcurementMonView />;
    case 'TASKS':
      return <TasksView />;
    case 'REPORTS':
      return <ReportsView />;
    case 'KNOWLEDGE_CENTER':
      return <KnowledgeCenterView />;
    case 'EXECUTION_HISTORY':
      return <ExecutionHistoryView />;
    case 'ROADMAP':
      return <RoadmapGanttView />;
    case 'SETTINGS':
      return <SettingsView focus="GENERAL" />;
    case 'INTEGRATIONS':
      return <SettingsView focus="INTEGRATIONS" />;
    default:
      return <ErpNotConfiguredView />;
  }
};

const ErpWorkspaceRouter: React.FC = () => {
  const { activeNode } = useErp();

  if (activeNode.specialView) {
    switch (activeNode.specialView) {
      case 'DASHBOARD':
        return <OperationalDashboardView />;
      case 'PRODUCTS_CATALOG':
        return <ProductsCatalogView />;
      case 'RATION_LAB':
        return <RationLabView />;
      case 'PRODUCTION_CALC':
        return <ProductionCalculatorView />;
      case 'WAREHOUSE':
        return <WarehouseView />;
      case 'PRODUCTION_ORDERS':
        return <ProductionOrdersView />;
      case 'SUPABASE_STATUS':
        return <SupabaseStatusView />;
      case 'ROADMAP':
        return (
          <div className="h-full overflow-y-auto p-2 bg-[#C0C0C0]">
            <RoadmapGanttView />
          </div>
        );
      case 'REPORTS':
        return (
          <div className="h-full overflow-y-auto p-2 bg-[#C0C0C0]">
            <ReportsView />
          </div>
        );
      case 'APPROVALS':
        return (
          <div className="h-full overflow-y-auto p-2 bg-[#C0C0C0]">
            <ApprovalCenterView />
          </div>
        );
      case 'DATA_CENTER':
        return <DataCenterView />;
      case 'PROCUREMENT_SHEETS':
        return <SheetsProcurementView />;
      case 'NOT_CONFIGURED':
      default:
        return <ErpNotConfiguredView />;
    }
  }

  if (activeNode.moduleId) {
    return (
      <div className="h-full overflow-y-auto p-2 bg-[#C0C0C0]">
        <div className="max-w-[1440px] mx-auto pb-2">
          <LegacyModuleRenderer moduleId={activeNode.moduleId} />
        </div>
      </div>
    );
  }

  return <ErpNotConfiguredView />;
};

const ErpShell: React.FC = () => {
  const { activeModule, setActiveModule } = useCommander();
  const { activeNode, selectNode } = useErp();
  const [desktopTreeOpen, setDesktopTreeOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useErpShortcuts();

  // Keep CommanderContext.activeModule synced with ERP tree selection without feedback loop
  const prevNodeIdRef = useRef<string>(activeNode.id);
  const prevModuleRef = useRef<ModuleId>(activeModule);

  useEffect(() => {
    const nodeChanged = prevNodeIdRef.current !== activeNode.id;
    const moduleChanged = prevModuleRef.current !== activeModule;
    prevNodeIdRef.current = activeNode.id;
    prevModuleRef.current = activeModule;

    if (nodeChanged && activeNode.moduleId && activeNode.moduleId !== activeModule) {
      prevModuleRef.current = activeNode.moduleId;
      setActiveModule(activeNode.moduleId);
      return;
    }

    if (moduleChanged && !nodeChanged) {
      const targetNodeId = MODULE_TO_ERP_NODE[activeModule];
      if (targetNodeId && targetNodeId !== activeNode.id && activeNode.moduleId !== activeModule) {
        prevNodeIdRef.current = targetNodeId;
        selectNode(targetNodeId);
      }
    }
  }, [activeNode.id, activeNode.moduleId, activeModule, setActiveModule, selectNode]);

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#C0C0C0] text-[#000000]">
      {/* Zone A: Top Title Bar */}
      <ErpTitleBar
        onToggleMobileNav={() => setMobileNavOpen((v) => !v)}
        desktopTreeOpen={desktopTreeOpen}
        onToggleDesktopTree={() => setDesktopTreeOpen((v) => !v)}
      />

      {/* Zone B: Classic Menu Bar + preserved PDF Export with Watermark */}
      <ErpMenuBar onToggleDesktopTree={() => setDesktopTreeOpen((v) => !v)} />

      {/* Zone C: Contextual Module Toolbar */}
      <ErpToolbar />

      {/* Zone D: 3-Column Workspace (Tree Sidebar | Main View | Inspector Panel) */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <ErpTreeSidebar
          desktopOpen={desktopTreeOpen}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex-1 min-w-0 min-h-0 overflow-hidden bg-[#C0C0C0]">
          <ErpWorkspaceRouter />
        </main>

        <ErpInspectorPanel />
      </div>

      {/* Zone E: Live Bottom Status Bar */}
      <ErpStatusBar />

      {/* Global Modals & PWA Indicator */}
      <ProductCardModal />
      <ErpGlobalSearchModal />
      <ErpHelpModals />
      <AgentDetailModal />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <CommanderProvider>
      <NavigationProvider>
        <ErpProvider>
          <GoogleSheetsProvider>
            <ErpShell />
          </GoogleSheetsProvider>
        </ErpProvider>
      </NavigationProvider>
    </CommanderProvider>
  );
}
