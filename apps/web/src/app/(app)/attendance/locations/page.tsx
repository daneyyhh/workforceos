'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Shield, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useDepartmentOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { GeofencePolicy, OfficeLocation } from '@/lib/types';

interface LocationHistoryRow {
  id: string;
  eventType: string;
  attendanceMode: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  distanceMeters?: string | number | null;
  verificationStatus: string;
  reasonNote?: string | null;
  capturedAt: string;
  employee?: { id: string; employeeCode: string; firstName: string; lastName: string };
  officeLocation?: { id: string; code: string; name: string } | null;
}

export default function AttendanceLocationsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const departments = useDepartmentOptions();

  const canManage = Boolean(hasPermission(me, 'workforce', 'UPDATE'));

  const [locOpen, setLocOpen] = useState(false);
  const [locCode, setLocCode] = useState('');
  const [locName, setLocName] = useState('');
  const [locCity, setLocCity] = useState('Bengaluru');
  const [locLat, setLocLat] = useState('12.9718915');
  const [locLon, setLocLon] = useState('77.6411545');
  const [locRadius, setLocRadius] = useState('150');

  const [geoOpen, setGeoOpen] = useState(false);
  const [geoName, setGeoName] = useState('');
  const [geoOfficeId, setGeoOfficeId] = useState('');
  const [geoDeptId, setGeoDeptId] = useState('');
  const [geoRadius, setGeoRadius] = useState('150');
  const [geoRequireOffice, setGeoRequireOffice] = useState(true);
  const [geoAllowOutsideReason, setGeoAllowOutsideReason] = useState(true);

  const locationsQuery = useQuery({
    queryKey: ['attendance', 'locations'],
    queryFn: async () => (await api.get<OfficeLocation[]>('/attendance/locations')).data,
  });

  const geofencesQuery = useQuery({
    queryKey: ['attendance', 'geofences'],
    queryFn: async () => (await api.get<GeofencePolicy[]>('/attendance/geofences')).data,
  });

  const historyQuery = useQuery({
    queryKey: ['attendance', 'location-history'],
    queryFn: async () => (await api.get<LocationHistoryRow[]>('/attendance/location-history', { limit: 40 })).data,
  });

  const createLocation = useMutation({
    mutationFn: () =>
      api.post('/attendance/locations', {
        code: locCode || undefined,
        name: locName,
        city: locCity,
        latitude: Number(locLat),
        longitude: Number(locLon),
        defaultRadiusMeters: Number(locRadius) || 150,
      }),
    onSuccess: () => {
      toast.success('Office location created');
      setLocOpen(false);
      setLocCode('');
      setLocName('');
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'locations'] });
    },
    onError: (err) => toast.error('Failed to create location', getErrorMessage(err)),
  });

  const createGeofence = useMutation({
    mutationFn: () =>
      api.post('/attendance/geofences', {
        name: geoName,
        officeLocationId: geoOfficeId,
        departmentId: geoDeptId || undefined,
        radiusMeters: Number(geoRadius) || 150,
        requireGeofenceForOffice: geoRequireOffice,
        allowOutsideWithReason: geoAllowOutsideReason,
      }),
    onSuccess: () => {
      toast.success('Geofence policy created');
      setGeoOpen(false);
      setGeoName('');
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'geofences'] });
    },
    onError: (err) => toast.error('Failed to create geofence', getErrorMessage(err)),
  });

  const purgeMutation = useMutation({
    mutationFn: () => api.post('/attendance/location-history/purge-expired'),
    onSuccess: (res: any) => {
      toast.success('Retention cleanup executed', `${res?.data?.anonymizedCount ?? 0} expired records anonymized.`);
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'location-history'] });
    },
    onError: (err) => toast.error('Retention cleanup failed', getErrorMessage(err)),
  });

  const locCols: Column<OfficeLocation>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'name', header: 'Office Name', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'city', header: 'City', render: (r) => r.city ?? '—' },
    {
      key: 'coords',
      header: 'Coordinates',
      render: (r) => `${Number(r.latitude).toFixed(5)}, ${Number(r.longitude).toFixed(5)}`,
    },
    { key: 'defaultRadiusMeters', header: 'Radius (m)', align: 'right' },
    {
      key: 'isActive',
      header: 'Status',
      render: (r) => <StatusBadge status={r.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
  ];

  const geoCols: Column<GeofencePolicy>[] = [
    { key: 'name', header: 'Policy Name', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'officeLocation', header: 'Office', render: (r) => r.officeLocation?.name ?? '—' },
    { key: 'department', header: 'Department Scope', render: (r) => r.department?.name ?? 'All Departments' },
    { key: 'radiusMeters', header: 'Radius (m)', align: 'right' },
    {
      key: 'rules',
      header: 'Enforcement',
      render: (r) =>
        `${r.requireGeofenceForOffice ? 'Required for Office' : 'Advisory'} · ${
          r.allowOutsideWithReason ? 'Outside flagged with reason' : 'Strict block outside'
        }`,
    },
  ];

  const histCols: Column<LocationHistoryRow>[] = [
    { key: 'capturedAt', header: 'Timestamp', render: (r) => formatDateTime(r.capturedAt) },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) =>
        r.employee ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})` : '—',
    },
    { key: 'attendanceMode', header: 'Mode', render: (r) => <StatusBadge status={r.attendanceMode} /> },
    { key: 'officeLocation', header: 'Office', render: (r) => r.officeLocation?.name ?? '—' },
    {
      key: 'distanceMeters',
      header: 'Distance',
      align: 'right',
      render: (r) => (r.distanceMeters !== null && r.distanceMeters !== undefined ? `${r.distanceMeters}m` : '—'),
    },
    { key: 'verificationStatus', header: 'Result', render: (r) => <StatusBadge status={r.verificationStatus} /> },
    { key: 'reasonNote', header: 'Note', render: (r) => r.reasonNote ?? '—' },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Geolocation & Perimeters"
        title="Office Locations & Geofences"
        description="Configure office coordinates, check-in radius rules, and inspect privacy-controlled verification logs."
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setGeoOpen(true)}>
                <Shield className="h-4 w-4" /> New geofence policy
              </Button>
              <Button size="sm" onClick={() => setLocOpen(true)}>
                <Plus className="h-4 w-4" /> Add office location
              </Button>
            </div>
          ) : null
        }
      />

      <Tabs defaultValue="locations">
        <TabsList>
          <TabsTrigger value="locations">Office Locations</TabsTrigger>
          <TabsTrigger value="geofences">Geofence Policies</TabsTrigger>
          <TabsTrigger value="history">Location Verification Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="locations">
          <Card>
            <DataTable
              columns={locCols}
              rows={locationsQuery.data ?? []}
              loading={locationsQuery.isLoading}
              emptyTitle="No office locations configured"
            />
          </Card>
        </TabsContent>

        <TabsContent value="geofences">
          <Card>
            <DataTable
              columns={geoCols}
              rows={geofencesQuery.data ?? []}
              loading={geofencesQuery.isLoading}
              emptyTitle="No geofence policies configured"
            />
          </Card>
        </TabsContent>

        <TabsContent value="history" className="space-y-3">
          {canManage ? (
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
              <span>Coordinates are only captured on explicit check-in/out and automatically expire per policy retention days.</span>
              <Button variant="outline" size="sm" onClick={() => purgeMutation.mutate()} disabled={purgeMutation.isPending}>
                <Trash2 className="h-3.5 w-3.5" /> Purge expired coordinates
              </Button>
            </div>
          ) : null}
          <Card>
            <DataTable
              columns={histCols}
              rows={historyQuery.data ?? []}
              loading={historyQuery.isLoading}
              emptyTitle="No location verification records found"
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={locOpen} onOpenChange={setLocOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Office Location</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Office Code" hint="Optional; auto-generated if omitted">
              <Input value={locCode} onChange={(e) => setLocCode(e.target.value)} placeholder="OFF-DEL" />
            </Field>
            <Field label="Office Name" required>
              <Input value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="Delhi NCR Hub" />
            </Field>
            <Field label="City">
              <Input value={locCity} onChange={(e) => setLocCity(e.target.value)} />
            </Field>
            <Field label="Default Geofence Radius (metres)" required>
              <Input type="number" value={locRadius} onChange={(e) => setLocRadius(e.target.value)} />
            </Field>
            <Field label="Latitude" required>
              <Input value={locLat} onChange={(e) => setLocLat(e.target.value)} />
            </Field>
            <Field label="Longitude" required>
              <Input value={locLon} onChange={(e) => setLocLon(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLocOpen(false)}>Cancel</Button>
            <Button disabled={!locName || createLocation.isPending} onClick={() => createLocation.mutate()}>
              <MapPin className="h-4 w-4" /> Save office
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={geoOpen} onOpenChange={setGeoOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Geofence Policy</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Policy Name" required className="sm:col-span-2">
              <Input value={geoName} onChange={(e) => setGeoName(e.target.value)} placeholder="Engineering HQ 150m Geofence" />
            </Field>
            <Field label="Office Location" required>
              <EntitySelect
                value={geoOfficeId}
                onValueChange={setGeoOfficeId}
                options={(locationsQuery.data ?? []).map((o) => ({ value: o.id, label: o.name }))}
                placeholder="Select office"
              />
            </Field>
            <Field label="Department (Optional)">
              <EntitySelect
                value={geoDeptId}
                onValueChange={setGeoDeptId}
                options={departments}
                placeholder="All departments"
                allowEmpty
              />
            </Field>
            <Field label="Radius (metres)" required>
              <Input type="number" value={geoRadius} onChange={(e) => setGeoRadius(e.target.value)} />
            </Field>
          </FormGrid>
          <div className="space-y-2 pt-2 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={geoRequireOffice} onChange={(e) => setGeoRequireOffice(e.target.checked)} />
              Require location check for In-Office check-in
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={geoAllowOutsideReason} onChange={(e) => setGeoAllowOutsideReason(e.target.checked)} />
              Allow outside-geofence check-in with mandatory reason (raises HR anomaly alert)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGeoOpen(false)}>Cancel</Button>
            <Button disabled={!geoName || !geoOfficeId || createGeofence.isPending} onClick={() => createGeofence.mutate()}>
              Save policy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
