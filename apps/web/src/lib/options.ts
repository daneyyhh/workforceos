'use client';

import { useQuery } from '@tanstack/react-query';
import { api, type QueryParams } from '@/lib/api';
import type {
  Candidate,
  Department,
  Designation,
  EmployeeSummary,
  JobOpening,
  LeaveType,
  Role,
  Shift,
  Team,
} from '@/lib/types';

export interface Option {
  value: string;
  label: string;
}

function useOptions<T>(
  key: string,
  path: string,
  mapper: (item: T) => Option,
  params?: QueryParams,
  enabled = true,
): Option[] {
  const query = useQuery({
    queryKey: ['options', key, params ?? {}],
    queryFn: async () => {
      const response = await api.get<T[]>(path, { limit: 200, ...params });
      return response.data.map(mapper);
    },
    enabled,
    staleTime: 120_000,
  });
  return query.data ?? [];
}

export function useEmployeeOptions(): Option[] {
  return useOptions<EmployeeSummary>('employees', '/employees', (employee) => ({
    value: employee.id,
    label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
  }));
}

export function useDepartmentOptions(): Option[] {
  return useOptions<Department>('departments', '/departments', (department) => ({
    value: department.id,
    label: `${department.name} (${department.code})`,
  }));
}

export function useDesignationOptions(): Option[] {
  return useOptions<Designation>('designations', '/designations', (designation) => ({
    value: designation.id,
    label: designation.title,
  }));
}

export function useTeamOptions(): Option[] {
  return useOptions<Team>('teams', '/organization/teams', (team) => ({
    value: team.id,
    label: `${team.name} (${team.code})`,
  }));
}

export function useShiftOptions(): Option[] {
  return useOptions<Shift>('shifts', '/shifts', (shift) => ({
    value: shift.id,
    label: `${shift.name} · ${shift.startTime}–${shift.endTime}`,
  }));
}

export function useLeaveTypeOptions(): Option[] {
  return useOptions<LeaveType>('leave-types', '/leave/types', (type) => ({
    value: type.id,
    label: type.name,
  }));
}

export function useSalaryStructureOptions(): Option[] {
  return useOptions<{ id: string; name: string; code: string }>(
    'salary-structures',
    '/payroll/structures',
    (structure) => ({ value: structure.id, label: `${structure.name} (${structure.code})` }),
  );
}

export function useRoleOptions(): Option[] {
  return useOptions<Role>('roles', '/roles', (role) => ({ value: role.id, label: role.name }));
}

export function useJobOptions(): Option[] {
  return useOptions<JobOpening>('jobs', '/recruitment/jobs', (job) => ({
    value: job.id,
    label: `${job.code} · ${job.title}`,
  }));
}

export function useCandidateOptions(): Option[] {
  return useOptions<Candidate>('candidates', '/candidates', (candidate) => ({
    value: candidate.id,
    label: `${candidate.firstName} ${candidate.lastName}`,
  }));
}

export function useCycleOptions(): Option[] {
  return useOptions<{ id: string; name: string }>('cycles', '/performance/cycles', (cycle) => ({
    value: cycle.id,
    label: cycle.name,
  }));
}
