'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ATTENDANCE_MODES } from '@workforceos/shared';
import {
  Clock,
  Coffee,
  Compass,
  Info,
  LogIn,
  LogOut,
  MapPin,
  Repeat,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, formatDateTime, formatTime, formatTimeFromMinutes } from '@/lib/format';
import type { OfficeLocation } from '@/lib/types';

interface TodayStatus {
  record: {
    id: string;
    checkInAt?: string | null;
    checkOutAt?: string | null;
    workedMinutes: number;
    breakMinutes: number;
    status: string;
    attendanceMode?: string;
    verificationStatus?: string;
    breaks?: Array<{ id: string; breakStartAt: string; breakEndAt?: string | null }>;
  } | null;
  shift: { name: string; startTime: string; endTime: string } | null;
  timezone: string;
}

interface LocationLogRow {
  id: string;
  eventType: string;
  attendanceMode: string;
  distanceMeters?: string | number | null;
  verificationStatus: string;
  consentGranted: boolean;
  reasonNote?: string | null;
  capturedAt: string;
  officeLocation?: { name: string; code: string } | null;
}

interface MyAttendanceRow {
  id: string;
  attendanceDate: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes: number;
  overtimeMinutes: number;
  status: string;
  source: string;
  attendanceMode?: string;
  verificationStatus?: string;
}

const MODE_LABELS: Record<string, string> = {
  OFFICE: 'In-Office (Geofence Verified)',
  HYBRID: 'Hybrid Office',
  WFH: 'Work From Home',
  FIELD: 'Field Work',
  CLIENT_SITE: 'Client Site',
};

export default function MyAttendancePage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<string>('OFFICE');
  const [officeId, setOfficeId] = useState<string>('');
  const [consentGranted, setConsentGranted] = useState<boolean>(false);
  const [reasonNote, setReasonNote] = useState<string>('');
  const [locationUnavailable, setLocationUnavailable] = useState<boolean>(false);
  const [capturedCoords, setCapturedCoords] = useState<{
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  } | null>(null);
  const [capturingGps, setCapturingGps] = useState(false);

  const locationsQuery = useQuery({
    queryKey: ['attendance', 'locations'],
    queryFn: async () => (await api.get<OfficeLocation[]>('/attendance/locations')).data,
  });

  useEffect(() => {
    if (!officeId && locationsQuery.data && locationsQuery.data.length > 0) {
      setOfficeId(locationsQuery.data[0].id);
    }
  }, [locationsQuery.data, officeId]);

  const myStatusQuery = useQuery({
    queryKey: ['attendance', 'my-status'],
    queryFn: async () => (await api.get<TodayStatus>('/attendance/my-status')).data,
  });

  const myHistoryQuery = useQuery({
    queryKey: ['attendance', 'my-history', me?.employee?.id],
    queryFn: async () =>
      (
        await api.get<MyAttendanceRow[]>('/attendance', {
          page: 1,
          limit: 14,
          employeeId: me?.employee?.id,
        })
      ).data,
    enabled: Boolean(me?.employee?.id),
  });

  const locationHistoryQuery = useQuery({
    queryKey: ['attendance', 'location-history', me?.employee?.id],
    queryFn: async () =>
      (
        await api.get<LocationLogRow[]>('/attendance/location-history', {
          employeeId: me?.employee?.id,
          limit: 10,
        })
      ).data,
    enabled: Boolean(me?.employee?.id),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['attendance'] });
  };

  async function requestBrowserPosition(): Promise<{
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  } | null> {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      return null;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: Math.round(pos.coords.accuracy),
          });
        },
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 },
      );
    });
  }

  const checkInMutation = useMutation({
    mutationFn: async () => {
      let coords = capturedCoords;
      if (consentGranted && !coords && !locationUnavailable && (mode === 'OFFICE' || mode === 'HYBRID')) {
        setCapturingGps(true);
        coords = await requestBrowserPosition();
        setCapturingGps(false);
        if (coords) setCapturedCoords(coords);
      }

      return api.post('/attendance/location-check-in', {
        attendanceMode: mode,
        officeLocationId: officeId || undefined,
        latitude: consentGranted ? coords?.latitude : undefined,
        longitude: consentGranted ? coords?.longitude : undefined,
        accuracyMeters: consentGranted ? coords?.accuracyMeters : undefined,
        consentGranted,
        consentTextVersion: 'v2.0-attendance-only',
        locationUnavailable: locationUnavailable || (!coords && (mode === 'OFFICE' || mode === 'HYBRID')),
        reasonNote: reasonNote || undefined,
      });
    },
    onSuccess: (res: any) => {
      const ver = res?.data?.verification?.verificationStatus ?? 'RECORDED';
      toast.success('Checked in successfully', `Location status: ${ver.replaceAll('_', ' ')}`);
      setReasonNote('');
      invalidateAll();
    },
    onError: (err) => {
      setCapturingGps(false);
      toast.error('Check-in blocked', getErrorMessage(err));
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: async () => {
      let coords: { latitude: number; longitude: number; accuracyMeters?: number } | null = null;
      if (consentGranted) {
        coords = await requestBrowserPosition();
      }
      return api.post('/attendance/location-check-out', {
        latitude: coords?.latitude,
        longitude: coords?.longitude,
        accuracyMeters: coords?.accuracyMeters,
        consentGranted: Boolean(coords && consentGranted),
        notes: reasonNote || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Checked out');
      invalidateAll();
    },
    onError: (err) => toast.error('Check-out failed', getErrorMessage(err)),
  });

  const breakMutation = useMutation({
    mutationFn: (endpoint: string) => api.post(endpoint, { source: 'WEB' }),
    onSuccess: (_d, endpoint) => {
      toast.success(endpoint.includes('start') ? 'Break started' : 'Break ended');
      invalidateAll();
    },
    onError: (err) => toast.error('Break action failed', getErrorMessage(err)),
  });

  const rec = myStatusQuery.data?.record;
  const isCheckedIn = Boolean(rec?.checkInAt && !rec?.checkOutAt);
  const onBreak = Boolean(rec?.breaks?.some((b) => !b.breakEndAt));

  const historyCols: Column<MyAttendanceRow>[] = [
    { key: 'attendanceDate', header: 'Date', render: (r) => formatDate(r.attendanceDate) },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'attendanceMode',
      header: 'Mode',
      render: (r) => <StatusBadge status={r.attendanceMode ?? 'OFFICE'} />,
    },
    {
      key: 'verificationStatus',
      header: 'Location',
      render: (r) => <StatusBadge status={r.verificationStatus ?? 'NOT_APPLICABLE'} />,
    },
    { key: 'checkInAt', header: 'Check in', render: (r) => formatTime(r.checkInAt) },
    { key: 'checkOutAt', header: 'Check out', render: (r) => formatTime(r.checkOutAt) },
    { key: 'workedMinutes', header: 'Worked', align: 'right', render: (r) => formatTimeFromMinutes(r.workedMinutes) },
  ];

  const locationCols: Column<LocationLogRow>[] = [
    { key: 'capturedAt', header: 'Captured at', render: (r) => formatDateTime(r.capturedAt) },
    { key: 'eventType', header: 'Action', render: (r) => <Badge variant="secondary">{r.eventType.replaceAll('_', ' ')}</Badge> },
    { key: 'attendanceMode', header: 'Mode', render: (r) => <StatusBadge status={r.attendanceMode} /> },
    {
      key: 'officeLocation',
      header: 'Office / Perimeter',
      render: (r) => r.officeLocation ? `${r.officeLocation.name}` : '—',
    },
    {
      key: 'distanceMeters',
      header: 'Distance',
      align: 'right',
      render: (r) => (r.distanceMeters !== null && r.distanceMeters !== undefined ? `${r.distanceMeters}m` : '—'),
    },
    {
      key: 'verificationStatus',
      header: 'Verification',
      render: (r) => <StatusBadge status={r.verificationStatus} />,
    },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Employee Self-Service"
        title="My Attendance & Work Mode"
        description="Check in by work mode with transparent check-in-only geolocation verification or submit a regularization request."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/workforce/availability"><Sparkles className="h-4 w-4" /> My Availability</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/shifts/swaps"><Repeat className="h-4 w-4" /> Shift Swaps</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/overtime"><Timer className="h-4 w-4" /> Overtime</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/attendance/adjustments">Regularize Attendance</Link>
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" /> Today&apos;s Attendance Session
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Shift: {myStatusQuery.data?.shift ? `${myStatusQuery.data.shift.name} (${myStatusQuery.data.shift.startTime}–${myStatusQuery.data.shift.endTime})` : 'Default'} · Timezone: Asia/Kolkata
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rec?.attendanceMode ? <StatusBadge status={rec.attendanceMode} /> : null}
            {rec?.verificationStatus ? <StatusBadge status={rec.verificationStatus} /> : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-5 border-t border-border pt-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Today&apos;s Status</p>
              <div className="mt-1">{rec ? <StatusBadge status={rec.status} /> : <span className="text-sm text-muted-foreground">Not checked in</span>}</div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Check in</p>
              <p className="mt-1 text-sm font-medium">{formatTime(rec?.checkInAt)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Check out</p>
              <p className="mt-1 text-sm font-medium">{formatTime(rec?.checkOutAt)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Worked / Break</p>
              <p className="mt-1 text-sm font-medium">
                {formatTimeFromMinutes(rec?.workedMinutes)} / {formatTimeFromMinutes(rec?.breakMinutes)}
              </p>
            </div>
          </div>

          {!rec?.checkInAt ? (
            <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
              <FormGrid columns={2}>
                <Field label="Work Mode" required>
                  <EntitySelect
                    value={mode}
                    onValueChange={setMode}
                    options={ATTENDANCE_MODES.map((m) => ({ value: m, label: MODE_LABELS[m] ?? m }))}
                  />
                </Field>
                <Field label="Assigned Office Perimeter">
                  <EntitySelect
                    value={officeId}
                    onValueChange={setOfficeId}
                    options={(locationsQuery.data ?? []).map((loc) => ({
                      value: loc.id,
                      label: `${loc.name} (${loc.defaultRadiusMeters}m radius)`,
                    }))}
                    placeholder="Select office location"
                  />
                </Field>
              </FormGrid>

              <div className="flex items-start gap-2.5 rounded-lg border border-primary/20 bg-primary-muted/40 p-3 text-xs text-foreground">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="space-y-1.5">
                  <p className="font-medium">Location Privacy & Consent Notice</p>
                  <p className="text-muted-foreground">
                    WorkforceOS only requests GPS coordinates at the moment you click Check In or Check Out to verify authorized office perimeter compliance. Continuous background tracking is never performed.
                  </p>
                  <label className="flex cursor-pointer items-center gap-2 pt-1 font-medium">
                    <input
                      type="checkbox"
                      checked={consentGranted}
                      onChange={(e) => {
                        setConsentGranted(e.target.checked);
                        if (e.target.checked) setLocationUnavailable(false);
                      }}
                      className="h-4 w-4 accent-primary"
                    />
                    I consent to one-time geolocation verification for this attendance punch
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                {consentGranted ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      setCapturingGps(true);
                      const pos = await requestBrowserPosition();
                      setCapturingGps(false);
                      if (pos) {
                        setCapturedCoords(pos);
                        setLocationUnavailable(false);
                        toast.success('GPS position captured', `Accuracy ±${pos.accuracyMeters ?? 0}m`);
                      } else {
                        setLocationUnavailable(true);
                        toast.error('GPS unavailable', 'You can still check in with a fallback reason or submit attendance regularization.');
                      }
                    }}
                  >
                    <Compass className="h-4 w-4" />
                    {capturingGps
                      ? 'Detecting location…'
                      : capturedCoords
                        ? `Captured (±${capturedCoords.accuracyMeters ?? 0}m)`
                        : 'Capture current GPS'}
                  </Button>
                ) : null}

                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={locationUnavailable}
                    onChange={(e) => setLocationUnavailable(e.target.checked)}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  GPS unavailable / fallback check-in with note
                </label>

                <div className="min-w-[220px] flex-1">
                  <Input
                    value={reasonNote}
                    onChange={(e) => setReasonNote(e.target.value)}
                    placeholder="Reason note (optional, required for remote/outside fallback)"
                  />
                </div>

                <Button
                  size="sm"
                  disabled={checkInMutation.isPending || capturingGps}
                  onClick={() => checkInMutation.mutate()}
                >
                  <LogIn className="h-4 w-4" /> {checkInMutation.isPending ? 'Checking in…' : 'Check In'}
                </Button>
              </div>
            </div>
          ) : isCheckedIn ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-success" />
                Active shift session started at {formatTime(rec?.checkInAt)}.
              </div>
              <div className="flex flex-wrap gap-2">
                {!onBreak ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={breakMutation.isPending}
                    onClick={() => breakMutation.mutate('/attendance/break/start')}
                  >
                    <Coffee className="h-4 w-4" /> Start break
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={breakMutation.isPending}
                    onClick={() => breakMutation.mutate('/attendance/break/end')}
                  >
                    <Coffee className="h-4 w-4" /> End break
                  </Button>
                )}
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={checkOutMutation.isPending}
                  onClick={() => checkOutMutation.mutate()}
                >
                  <LogOut className="h-4 w-4" /> {checkOutMutation.isPending ? 'Checking out…' : 'Check Out'}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>My Recent Attendance (14 Days)</CardTitle></CardHeader>
          <DataTable
            columns={historyCols}
            rows={myHistoryQuery.data ?? []}
            loading={myHistoryQuery.isLoading}
            emptyTitle="No attendance logs recorded yet"
          />
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" /> My Location Verification Log
            </CardTitle>
          </CardHeader>
          <DataTable
            columns={locationCols}
            rows={locationHistoryQuery.data ?? []}
            loading={locationHistoryQuery.isLoading}
            emptyTitle="No location verification events recorded"
          />
        </Card>
      </div>
    </div>
  );
}
