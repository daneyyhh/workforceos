'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Fingerprint, KeyRound, Plus, RefreshCw, Users } from 'lucide-react';
import { BIOMETRIC_PROVIDERS } from '@workforceos/shared';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input, Textarea } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { BiometricDevice, OfficeLocation } from '@/lib/types';

interface SyncLogRow {
  id: string;
  triggerMode: string;
  status: string;
  totalFetched: number;
  ingestedCount: number;
  duplicateCount: number;
  unmappedCount: number;
  errorCount: number;
  errorSummary?: string | null;
  startedAt: string;
  device?: { code: string; name: string; provider: string };
}

interface DeviceMappingRow {
  id: string;
  deviceUserId: string;
  badgeNumber?: string | null;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string };
}

export default function BiometricsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canCreate = Boolean(hasPermission(me, 'biometrics', 'CREATE'));
  const canProcess = Boolean(hasPermission(me, 'biometrics', 'PROCESS'));

  const [devOpen, setDevOpen] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [devName, setDevName] = useState('');
  const [devProvider, setDevProvider] = useState('ZKTECO');
  const [devOfficeId, setDevOfficeId] = useState('');
  const [devSerial, setDevSerial] = useState('');
  const [devEndpoint, setDevEndpoint] = useState('fixture://zkteco/custom');
  const [devApiKey, setDevApiKey] = useState('');

  const [syncDevice, setSyncDevice] = useState<BiometricDevice | null>(null);
  const [syncJsonText, setSyncJsonText] = useState('');

  const [mapDevice, setMapDevice] = useState<BiometricDevice | null>(null);
  const [mapEmpId, setMapEmpId] = useState('');
  const [mapDeviceUserId, setMapDeviceUserId] = useState('');

  const devicesQuery = useQuery({
    queryKey: ['biometrics', 'devices'],
    queryFn: async () => (await api.get<BiometricDevice[]>('/biometrics/devices')).data,
  });

  const logsQuery = useQuery({
    queryKey: ['biometrics', 'sync-logs'],
    queryFn: async () => (await api.get<SyncLogRow[]>('/biometrics/sync-logs')).data,
  });

  const locationsQuery = useQuery({
    queryKey: ['attendance', 'locations'],
    queryFn: async () => (await api.get<OfficeLocation[]>('/attendance/locations')).data,
  });

  const mappingsQuery = useQuery({
    queryKey: ['biometrics', 'mappings', mapDevice?.id],
    queryFn: async () => (await api.get<DeviceMappingRow[]>(`/biometrics/devices/${mapDevice!.id}/mappings`)).data,
    enabled: Boolean(mapDevice?.id),
  });

  const createDeviceMutation = useMutation({
    mutationFn: () =>
      api.post('/biometrics/devices', {
        code: devCode || undefined,
        name: devName,
        provider: devProvider,
        officeLocationId: devOfficeId || undefined,
        serialNumber: devSerial || undefined,
        endpointUrl: devEndpoint || undefined,
        credentials: devApiKey ? { apiKey: devApiKey } : { apiKey: 'adapter-default-key' },
      }),
    onSuccess: () => {
      toast.success('Biometric device registered', 'Credentials encrypted using AES-256-GCM.');
      setDevOpen(false);
      setDevName('');
      setDevCode('');
      void queryClient.invalidateQueries({ queryKey: ['biometrics'] });
    },
    onError: (err) => toast.error('Registration failed', getErrorMessage(err)),
  });

  const testConnMutation = useMutation({
    mutationFn: (id: string) => api.post(`/biometrics/devices/${id}/test-connection`),
    onSuccess: (res: any) => {
      const d = res?.data;
      toast.success(d?.ok ? 'Adapter connection OK' : 'Adapter check notice', d?.message ?? 'Verified');
    },
    onError: (err) => toast.error('Connection test failed', getErrorMessage(err)),
  });

  const triggerSyncMutation = useMutation({
    mutationFn: async () => {
      let rawEvents: Array<Record<string, unknown>> | undefined;
      if (syncJsonText.trim()) {
        rawEvents = JSON.parse(syncJsonText) as Array<Record<string, unknown>>;
      }
      return api.post(`/biometrics/devices/${syncDevice!.id}/sync`, { rawEvents });
    },
    onSuccess: (res: any) => {
      const log = res?.data;
      toast.success(
        `Sync ${log?.status ?? 'DONE'}`,
        `Ingested ${log?.ingestedCount ?? 0}, duplicates skipped ${log?.duplicateCount ?? 0}, unmapped ${log?.unmappedCount ?? 0}.`,
      );
      setSyncDevice(null);
      setSyncJsonText('');
      void queryClient.invalidateQueries({ queryKey: ['biometrics'] });
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
    onError: (err) => toast.error('Sync failed', getErrorMessage(err)),
  });

  const addMappingMutation = useMutation({
    mutationFn: () =>
      api.post(`/biometrics/devices/${mapDevice!.id}/mappings`, {
        employeeId: mapEmpId,
        deviceUserId: mapDeviceUserId,
      }),
    onSuccess: () => {
      toast.success('Employee mapped to biometric ID');
      setMapEmpId('');
      setMapDeviceUserId('');
      void queryClient.invalidateQueries({ queryKey: ['biometrics'] });
    },
    onError: (err) => toast.error('Mapping failed', getErrorMessage(err)),
  });

  const devCols: Column<BiometricDevice>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'name', header: 'Device Name', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'provider', header: 'Adapter', render: (r) => <Badge variant="outline">{r.provider}</Badge> },
    {
      key: 'credentials',
      header: 'Credentials',
      render: (r) => (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <KeyRound className="h-3 w-3 text-success" />
          {r.hasCredentials ? 'AES-256 Encrypted' : 'Unset'}
        </span>
      ),
    },
    {
      key: 'mappings',
      header: 'Mapped Staff',
      align: 'right',
      render: (r) => r._count?.mappings ?? 0,
    },
    {
      key: 'lastSyncStatus',
      header: 'Last Sync',
      render: (r) => (
        <div>
          <StatusBadge status={r.lastSyncStatus ?? 'DRAFT'} />
          <p className="mt-0.5 text-2xs text-muted-foreground">{r.lastSyncMessage ?? 'Never synced'}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button variant="outline" size="sm" onClick={() => setMapDevice(r)}>
            <Users className="h-3.5 w-3.5" /> Mappings
          </Button>
          {canProcess ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => testConnMutation.mutate(r.id)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Test
              </Button>
              <Button size="sm" onClick={() => setSyncDevice(r)}>
                <RefreshCw className="h-3.5 w-3.5" /> Sync
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  const logCols: Column<SyncLogRow>[] = [
    { key: 'startedAt', header: 'Started', render: (r) => formatDateTime(r.startedAt) },
    { key: 'device', header: 'Device', render: (r) => r.device ? `${r.device.name} (${r.device.provider})` : '—' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'totalFetched', header: 'Fetched', align: 'right' },
    { key: 'ingestedCount', header: 'Ingested', align: 'right' },
    { key: 'duplicateCount', header: 'Duplicates', align: 'right' },
    { key: 'unmappedCount', header: 'Unmapped', align: 'right' },
    { key: 'errorSummary', header: 'Notes', render: (r) => r.errorSummary ?? 'Clean sync' },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Hardware & Adapter Framework"
        title="Biometric Attendance Integrations"
        description="Manage ZKTeco, eSSL, and documented API adapters with encrypted credentials, replay protection, and sync logs."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setDevOpen(true)}>
              <Plus className="h-4 w-4" /> Register device
            </Button>
          ) : null
        }
      />

      <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        <Fingerprint className="h-4 w-4 shrink-0 text-primary" />
        WorkforceOS stores only device IDs, AES-256-GCM encrypted integration tokens, and punch timestamps. Raw biometric fingerprints or face templates are explicitly rejected.
      </div>

      <Tabs defaultValue="devices">
        <TabsList>
          <TabsTrigger value="devices">Registered Devices</TabsTrigger>
          <TabsTrigger value="logs">Synchronization History</TabsTrigger>
        </TabsList>

        <TabsContent value="devices">
          <Card>
            <DataTable
              columns={devCols}
              rows={devicesQuery.data ?? []}
              loading={devicesQuery.isLoading}
              emptyTitle="No biometric devices registered"
            />
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <DataTable
              columns={logCols}
              rows={logsQuery.data ?? []}
              loading={logsQuery.isLoading}
              emptyTitle="No synchronization runs recorded yet"
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={devOpen} onOpenChange={setDevOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Register Biometric Device</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Device Code" hint="Auto-generated if omitted">
              <Input value={devCode} onChange={(e) => setDevCode(e.target.value)} placeholder="BIO-ZK-BLR-02" />
            </Field>
            <Field label="Device Name" required>
              <Input value={devName} onChange={(e) => setDevName(e.target.value)} placeholder="Floor 2 Lobby Gate" />
            </Field>
            <Field label="Provider Adapter" required>
              <EntitySelect
                value={devProvider}
                onValueChange={setDevProvider}
                options={BIOMETRIC_PROVIDERS.map((p) => ({ value: p, label: p.replaceAll('_', ' ') }))}
              />
            </Field>
            <Field label="Office Location">
              <EntitySelect
                value={devOfficeId}
                onValueChange={setDevOfficeId}
                options={(locationsQuery.data ?? []).map((o) => ({ value: o.id, label: o.name }))}
                placeholder="Select office"
                allowEmpty
              />
            </Field>
            <Field label="Serial Number">
              <Input value={devSerial} onChange={(e) => setDevSerial(e.target.value)} placeholder="ZKT-2026-99" />
            </Field>
            <Field label="Endpoint URL">
              <Input value={devEndpoint} onChange={(e) => setDevEndpoint(e.target.value)} />
            </Field>
            <Field label="API Key / Secret (AES-256 Encrypted)" className="sm:col-span-2">
              <Input type="password" value={devApiKey} onChange={(e) => setDevApiKey(e.target.value)} placeholder="Stored encrypted; never exposed in UI" />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDevOpen(false)}>Cancel</Button>
            <Button disabled={!devName || createDeviceMutation.isPending} onClick={() => createDeviceMutation.mutate()}>
              Register device
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(syncDevice)} onOpenChange={(o) => !o && setSyncDevice(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Synchronize {syncDevice?.name}</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">
            Leave JSON blank to execute the configured {syncDevice?.provider} adapter/fixture pull, or paste raw device event JSON to test ingestion & duplicate filtering.
          </p>
          <Field label="Optional Raw Punch Events (JSON Array)">
            <Textarea
              rows={5}
              value={syncJsonText}
              onChange={(e) => setSyncJsonText(e.target.value)}
              placeholder='[{"pin":"ZK1001","checktime":"2026-12-01 09:30:00","status":0,"logid":"EVT-1"}]'
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSyncDevice(null)}>Cancel</Button>
            <Button disabled={triggerSyncMutation.isPending} onClick={() => triggerSyncMutation.mutate()}>
              <RefreshCw className="h-4 w-4" /> {triggerSyncMutation.isPending ? 'Syncing…' : 'Run sync'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(mapDevice)} onOpenChange={(o) => !o && setMapDevice(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Employee ID Mappings — {mapDevice?.name}</DialogTitle></DialogHeader>
          {canCreate ? (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Employee" className="min-w-[200px] flex-1">
                <EntitySelect value={mapEmpId} onValueChange={setMapEmpId} options={employees} placeholder="Select employee" />
              </Field>
              <Field label="Device User ID / PIN" className="w-40">
                <Input value={mapDeviceUserId} onChange={(e) => setMapDeviceUserId(e.target.value)} placeholder="ZK1001" />
              </Field>
              <Button disabled={!mapEmpId || !mapDeviceUserId || addMappingMutation.isPending} onClick={() => addMappingMutation.mutate()}>
                Map
              </Button>
            </div>
          ) : null}
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
            {(mappingsQuery.data ?? []).map((m) => (
              <div key={m.id} className="flex items-center justify-between border-b border-border px-3 py-2 text-xs last:border-b-0">
                <span className="font-medium">
                  {m.employee.firstName} {m.employee.lastName} ({m.employee.employeeCode})
                </span>
                <Badge variant="secondary">PIN: {m.deviceUserId}</Badge>
              </div>
            ))}
            {mappingsQuery.data?.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">No employees mapped to this device yet.</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMapDevice(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
