import { GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';

/**
 * Role landing views for Phase 3 route verification.
 * Full feature workflows are implemented in Phases 4–7.
 */
export function NurseHomePage() {
  return (
    <AppShell
      title="Collection Nurse Workspace"
      subtitle="Record donor visits, evaluate screening eligibility, and generate barcode bag labels."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Safe Collections Save Lives"
          message="Accurate donor screening protects both our donors and every patient receiving a unit."
          metricLabel="Collection Station Ready"
        />
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Donor Screening & Bag Collection</CardTitle>
              <Badge tone="crimson">Phase 4 Next</Badge>
            </div>
            <CardDescription>
              Donor intake, server-evaluated eligibility, and Code128 printable bag labels will
              appear here.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </AppShell>
  );
}

export function LabHomePage() {
  return (
    <AppShell
      title="Lab Technician Workspace"
      subtitle="Verify ABO/Rh blood types and screen collected bags against safety standards."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Every Test Protects a Patient"
          message="Laboratory verification guarantees only safe, accurately typed blood enters inventory."
          metricLabel="Lab Queue Active"
        />
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Pending Blood Bag Testing</CardTitle>
              <Badge tone="crimson">Phase 5 Next</Badge>
            </div>
            <CardDescription>
              Barcode lookup, ABO/Rh grouping, and safe release or quarantine controls will appear
              here.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </AppShell>
  );
}

export function InventoryHomePage() {
  return (
    <AppShell
      title="Inventory Official Workspace"
      subtitle="Monitor blood stock by type, record phone/walk-in requests, and manage FEFO dispatch."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Connecting Stock to Urgent Care"
          message="First-Expired, First-Out allocation minimizes waste and keeps safe units ready."
          metricLabel="Inventory Active"
        />
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Blood Type Stock & Requests</CardTitle>
              <Badge tone="crimson">Phase 6 Next</Badge>
            </div>
            <CardDescription>
              Live blood-type counts, request intake, and handover/cancellation tables will appear
              here.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </AppShell>
  );
}

export function AdminHomePage() {
  return (
    <AppShell
      title="Administrator Oversight"
      subtitle="Review donation pipelines, audit logs, staff accounts, and clinical standards."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="End-to-End Clinical Accountability"
          message="Monitor daily donations, lab safety rates, and active staff across the blood bank."
          metricLabel="Admin Console"
        />
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Operations Summary & Staff Directory</CardTitle>
              <Badge tone="crimson">Phase 7 Next</Badge>
            </div>
            <CardDescription>
              Oversight tables, employee management, and screening/lab standards editors will
              appear here.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </AppShell>
  );
}
