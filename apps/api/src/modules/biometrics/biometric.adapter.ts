import { BadRequestException } from '@nestjs/common';
import { BiometricProviderType } from '@prisma/client';
import { parse as csvParse } from 'csv-parse/sync';

export interface BiometricDeviceDescriptor {
  id: string;
  code: string;
  name: string;
  provider: BiometricProviderType;
  serialNumber: string | null;
  endpointUrl: string | null;
}

export interface NormalizedBiometricPunch {
  deviceUserId: string;
  employeeCodeHint?: string;
  eventTimestamp: Date;
  externalEventId: string;
  direction: 'IN' | 'OUT' | 'PUNCH';
  rawPayload: Record<string, unknown>;
}

export interface BiometricAdapter {
  readonly provider: BiometricProviderType;
  testConnection(
    device: BiometricDeviceDescriptor,
    credentials: Record<string, unknown>,
  ): Promise<{ ok: boolean; latencyMs: number; message: string; fixtureMode: boolean }>;
  parseEvents(
    device: BiometricDeviceDescriptor,
    credentials: Record<string, unknown>,
    input?: { rawEvents?: Array<Record<string, unknown>>; csvPayload?: string },
  ): Promise<NormalizedBiometricPunch[]>;
}

function assertSafePayload(record: Record<string, unknown>) {
  const forbiddenKeys = ['template', 'fingerprint', 'facevector', 'iris', 'biometricdata'];
  for (const key of Object.keys(record)) {
    const norm = key.toLowerCase().replace(/[^a-z]/g, '');
    if (forbiddenKeys.some((fk) => norm.includes(fk))) {
      throw new BadRequestException(
        `Security policy violation: raw biometric templates ("${key}") must not be transmitted or stored in WorkforceOS.`,
      );
    }
  }
}

function parseTimestampOrThrow(val: unknown, fallbackLabel: string): Date {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return val;
  if (typeof val === 'string' || typeof val === 'number') {
    const str = String(val).trim();
    // Handle naive IST timestamp "YYYY-MM-DD HH:mm:ss" by appending +05:30 if no TZ
    const isoLike = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(str)
      ? `${str.replace(' ', 'T')}+05:30`
      : str;
    const d = new Date(isoLike);
    if (!Number.isNaN(d.getTime())) return d;
  }
  throw new BadRequestException(`Invalid timestamp in biometric payload (${fallbackLabel})`);
}

function buildDeterministicExternalId(
  deviceCode: string,
  userId: string,
  ts: Date,
  direction: string,
  explicitId?: unknown,
): string {
  if (explicitId !== undefined && explicitId !== null && String(explicitId).trim()) {
    return String(explicitId).trim().slice(0, 110);
  }
  return `${deviceCode}:${userId}:${ts.toISOString()}:${direction}`.slice(0, 110);
}

export class ZktecoAdapter implements BiometricAdapter {
  readonly provider = BiometricProviderType.ZKTECO;

  async testConnection(
    device: BiometricDeviceDescriptor,
    credentials: Record<string, unknown>,
  ) {
    const isFixture = !device.endpointUrl || device.endpointUrl.startsWith('fixture://');
    if (isFixture) {
      return {
        ok: Boolean(credentials.apiKey || credentials.deviceSecret),
        latencyMs: 12,
        fixtureMode: true,
        message: credentials.apiKey
          ? `Connected to ZKTeco fixture endpoint (${device.serialNumber || device.code})`
          : 'Missing API key credential for ZKTeco fixture',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const start = Date.now();
    try {
      const res = await fetch(device.endpointUrl!, {
        method: 'GET',
        headers: credentials.apiKey ? { Authorization: `Bearer ${String(credentials.apiKey)}` } : {},
        signal: controller.signal,
      });
      return {
        ok: res.ok,
        latencyMs: Date.now() - start,
        fixtureMode: false,
        message: `HTTP ${res.status} from ZKTeco endpoint`,
      };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        fixtureMode: false,
        message: `Unreachable endpoint: ${err?.message || 'connection failed'}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async parseEvents(
    device: BiometricDeviceDescriptor,
    _credentials: Record<string, unknown>,
    input?: { rawEvents?: Array<Record<string, unknown>>; csvPayload?: string },
  ): Promise<NormalizedBiometricPunch[]> {
    const rows: Array<Record<string, unknown>> = [];

    if (input?.rawEvents && input.rawEvents.length > 0) {
      rows.push(...input.rawEvents);
    } else if (input?.csvPayload) {
      const parsed = csvParse(input.csvPayload, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Array<Record<string, unknown>>;
      rows.push(...parsed);
    } else if (!device.endpointUrl || device.endpointUrl.startsWith('fixture://')) {
      // Realistic fixture punches synced against mapped ZK1001..ZK1002 if triggered manually
      const today = new Date().toISOString().slice(0, 10);
      rows.push({
        pin: 'ZK1001',
        checktime: `${today} 09:28:14`,
        status: 0,
        verify: 1,
        logid: `ZK-FIX-${today}-1001-IN`,
      });
    } else {
      throw new BadRequestException(
        'Live device pull requires rawEvents/csvPayload upload or a reachable push/pull agent gateway.',
      );
    }

    return rows.map((row, idx) => {
      assertSafePayload(row);
      const userId = String(
        row.pin ?? row.PIN ?? row.deviceUserId ?? row.userId ?? '',
      ).trim();
      if (!userId) {
        throw new BadRequestException(`ZKTeco row ${idx + 1} missing pin / deviceUserId`);
      }
      const ts = parseTimestampOrThrow(
        row.checktime ?? row.CHECKTIME ?? row.timestamp,
        `row ${idx + 1}`,
      );
      const statusRaw = String(row.status ?? row.inOut ?? row.direction ?? '0').toUpperCase();
      const direction: 'IN' | 'OUT' | 'PUNCH' =
        statusRaw === '0' || statusRaw === 'IN' || statusRaw === 'CHECK_IN'
          ? 'IN'
          : statusRaw === '1' || statusRaw === 'OUT' || statusRaw === 'CHECK_OUT'
            ? 'OUT'
            : 'PUNCH';

      return {
        deviceUserId: userId,
        eventTimestamp: ts,
        externalEventId: buildDeterministicExternalId(
          device.code,
          userId,
          ts,
          direction,
          row.logid ?? row.externalEventId ?? row.id,
        ),
        direction,
        rawPayload: row,
      };
    });
  }
}

export class EsslAdapter implements BiometricAdapter {
  readonly provider = BiometricProviderType.ESSL;

  async testConnection(
    device: BiometricDeviceDescriptor,
    credentials: Record<string, unknown>,
  ) {
    const isFixture = !device.endpointUrl || device.endpointUrl.startsWith('fixture://');
    if (isFixture) {
      return {
        ok: Boolean(credentials.apiKey || credentials.username),
        latencyMs: 14,
        fixtureMode: true,
        message: `Connected to eSSL fixture endpoint (${device.serialNumber || device.code})`,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const start = Date.now();
    try {
      const res = await fetch(device.endpointUrl!, { method: 'GET', signal: controller.signal });
      return {
        ok: res.ok,
        latencyMs: Date.now() - start,
        fixtureMode: false,
        message: `HTTP ${res.status} from eSSL gateway`,
      };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        fixtureMode: false,
        message: `Unreachable eSSL endpoint: ${err?.message || 'connection failed'}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async parseEvents(
    device: BiometricDeviceDescriptor,
    _credentials: Record<string, unknown>,
    input?: { rawEvents?: Array<Record<string, unknown>>; csvPayload?: string },
  ): Promise<NormalizedBiometricPunch[]> {
    const rows: Array<Record<string, unknown>> = [];

    if (input?.rawEvents && input.rawEvents.length > 0) {
      rows.push(...input.rawEvents);
    } else if (input?.csvPayload) {
      const parsed = csvParse(input.csvPayload, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Array<Record<string, unknown>>;
      rows.push(...parsed);
    } else if (!device.endpointUrl || device.endpointUrl.startsWith('fixture://')) {
      const today = new Date().toISOString().slice(0, 10);
      rows.push({
        EmpCode: 'ZK1001',
        LogDate: `${today} 09:31:00`,
        Direction: 'in',
        LogId: `ESSL-FIX-${today}-01`,
      });
    } else {
      throw new BadRequestException('eSSL pull requires rawEvents or csvPayload export batch.');
    }

    return rows.map((row, idx) => {
      assertSafePayload(row);
      const userId = String(
        row.EmpCode ?? row.empCode ?? row.deviceUserId ?? '',
      ).trim();
      if (!userId) {
        throw new BadRequestException(`eSSL row ${idx + 1} missing EmpCode`);
      }
      const ts = parseTimestampOrThrow(
        row.LogDate ?? row.logDate ?? row.timestamp,
        `row ${idx + 1}`,
      );
      const dirRaw = String(row.Direction ?? row.direction ?? '').toLowerCase();
      const direction: 'IN' | 'OUT' | 'PUNCH' =
        dirRaw === 'in' || dirRaw === '0'
          ? 'IN'
          : dirRaw === 'out' || dirRaw === '1'
            ? 'OUT'
            : 'PUNCH';

      return {
        deviceUserId: userId,
        employeeCodeHint: userId.startsWith('WOS-') ? userId : undefined,
        eventTimestamp: ts,
        externalEventId: buildDeterministicExternalId(
          device.code,
          userId,
          ts,
          direction,
          row.LogId ?? row.externalEventId,
        ),
        direction,
        rawPayload: row,
      };
    });
  }
}

export class GenericBiometricAdapter implements BiometricAdapter {
  readonly provider = BiometricProviderType.GENERIC_API;

  async testConnection(
    device: BiometricDeviceDescriptor,
    credentials: Record<string, unknown>,
  ) {
    const isFixture = !device.endpointUrl || device.endpointUrl.startsWith('fixture://');
    if (isFixture) {
      return {
        ok: true,
        latencyMs: 5,
        fixtureMode: true,
        message: `Generic CSV/API adapter ready for ${device.code}`,
      };
    }
    return {
      ok: Boolean(credentials),
      latencyMs: 5,
      fixtureMode: false,
      message: `Generic webhook/API adapter configured at ${device.endpointUrl}`,
    };
  }

  async parseEvents(
    device: BiometricDeviceDescriptor,
    _credentials: Record<string, unknown>,
    input?: { rawEvents?: Array<Record<string, unknown>>; csvPayload?: string },
  ): Promise<NormalizedBiometricPunch[]> {
    const rows: Array<Record<string, unknown>> = [];
    if (input?.rawEvents && input.rawEvents.length > 0) {
      rows.push(...input.rawEvents);
    } else if (input?.csvPayload) {
      const parsed = csvParse(input.csvPayload, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Array<Record<string, unknown>>;
      rows.push(...parsed);
    } else {
      throw new BadRequestException('Generic API/CSV adapter requires rawEvents or csvPayload.');
    }

    return rows.map((row, idx) => {
      assertSafePayload(row);
      const userId = String(row.deviceUserId ?? row.employeeCode ?? row.userId ?? '').trim();
      if (!userId) {
        throw new BadRequestException(`Generic punch row ${idx + 1} missing deviceUserId`);
      }
      const ts = parseTimestampOrThrow(row.timestamp ?? row.eventTimestamp, `row ${idx + 1}`);
      const dirRaw = String(row.direction ?? 'PUNCH').toUpperCase();
      const direction: 'IN' | 'OUT' | 'PUNCH' =
        dirRaw === 'IN' || dirRaw === 'CHECK_IN'
          ? 'IN'
          : dirRaw === 'OUT' || dirRaw === 'CHECK_OUT'
            ? 'OUT'
            : 'PUNCH';

      return {
        deviceUserId: userId,
        employeeCodeHint: row.employeeCode ? String(row.employeeCode) : undefined,
        eventTimestamp: ts,
        externalEventId: buildDeterministicExternalId(
          device.code,
          userId,
          ts,
          direction,
          row.externalEventId ?? row.externalId,
        ),
        direction,
        rawPayload: row,
      };
    });
  }
}

export class BiometricAdapterRegistry {
  private readonly adapters: Record<BiometricProviderType, BiometricAdapter> = {
    [BiometricProviderType.ZKTECO]: new ZktecoAdapter(),
    [BiometricProviderType.ESSL]: new EsslAdapter(),
    [BiometricProviderType.GENERIC_API]: new GenericBiometricAdapter(),
  };

  getAdapter(provider: BiometricProviderType): BiometricAdapter {
    const adapter = this.adapters[provider];
    if (!adapter) {
      throw new BadRequestException(`Unsupported biometric provider: ${provider}`);
    }
    return adapter;
  }
}
