'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { todayIso } from '@/lib/format';
import {
  useCandidateOptions,
  useDepartmentOptions,
  useDesignationOptions,
  useEmployeeOptions,
} from '@/lib/options';
import type { Candidate } from '@/lib/types';
import { CANDIDATE_STAGES } from '@workforceos/shared';

function invalidateTalentQueries(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['talent'] });
  void queryClient.invalidateQueries({ queryKey: ['recruitment'] });
  void queryClient.invalidateQueries({ queryKey: ['candidates'] });
  void queryClient.invalidateQueries({ queryKey: ['candidate'] });
  void queryClient.invalidateQueries({ queryKey: ['interviews'] });
  void queryClient.invalidateQueries({ queryKey: ['offers'] });
  void queryClient.invalidateQueries({ queryKey: ['options', 'candidates'] });
  void queryClient.invalidateQueries({ queryKey: ['options', 'jobs'] });
}

export function StageTransitionDialog({
  candidate,
  initialStage,
  onClose,
}: {
  candidate: Pick<Candidate, 'id' | 'firstName' | 'lastName' | 'stage' | 'jobOpeningId'> | null;
  initialStage?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [stage, setStage] = useState(initialStage || candidate?.stage || 'SCREENING');
  const [notes, setNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    if (candidate) {
      setStage(initialStage || candidate.stage);
      setNotes('');
      setRejectionReason('');
    }
  }, [candidate, initialStage]);

  const mutation = useMutation({
    mutationFn: () =>
      api.post(`/talent/candidates/${candidate!.id}/stage`, {
        stage,
        jobOpeningId: candidate!.jobOpeningId,
        notes: notes.trim() || undefined,
        rejectionReason: stage === 'REJECTED' ? rejectionReason.trim() : undefined,
      }),
    onSuccess: () => {
      toast.success('Pipeline stage updated', `Moved to ${stage}`);
      invalidateTalentQueries(queryClient);
      onClose();
    },
    onError: (err) => toast.error('Stage update failed', getErrorMessage(err)),
  });

  const isReject = stage === 'REJECTED';
  const invalid = !stage || (isReject && !rejectionReason.trim());

  return (
    <Dialog open={Boolean(candidate)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Update Stage — {candidate?.firstName} {candidate?.lastName}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Target Stage" required>
            <EntitySelect
              value={stage}
              onValueChange={setStage}
              options={CANDIDATE_STAGES.filter((s) => s !== 'HIRED').map((s) => ({
                value: s,
                label: s.replaceAll('_', ' '),
              }))}
            />
          </Field>
          {isReject ? (
            <Field label="Rejection Reason" required>
              <Input
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Role experience mismatch / Failed technical assessment"
              />
            </Field>
          ) : null}
          <Field label="Internal Notes">
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional interviewer or HR remarks…"
              className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant={isReject ? 'destructive' : 'default'}
            disabled={invalid || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? 'Saving…' : 'Update stage'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GenerateOfferDialog({
  open,
  candidate,
  onClose,
}: {
  open: boolean;
  candidate?: Pick<Candidate, 'id' | 'firstName' | 'lastName' | 'expectedCtc' | 'jobOpeningId' | 'jobOpening'> | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const candidates = useCandidateOptions();
  const departments = useDepartmentOptions();
  const designations = useDesignationOptions();

  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [offeredPosition, setOfferedPosition] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [designationId, setDesignationId] = useState('');
  const [offeredAnnualCtc, setOfferedAnnualCtc] = useState('');
  const [proposedJoiningDate, setProposedJoiningDate] = useState(todayIso());
  const [expiresAt, setExpiresAt] = useState('');
  const [status, setStatus] = useState<'SENT' | 'DRAFT'>('SENT');
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedCandidateId(candidate?.id ?? '');
      setOfferedPosition(candidate?.jobOpening?.title ?? '');
      setDepartmentId(candidate?.jobOpening?.departmentId ?? candidate?.jobOpening?.department?.id ?? '');
      setDesignationId(candidate?.jobOpening?.designation?.id ?? '');
      setOfferedAnnualCtc(candidate?.expectedCtc ? String(Math.round(Number(candidate.expectedCtc))) : '');
      const exp = new Date();
      exp.setDate(exp.getDate() + 14);
      setExpiresAt(exp.toISOString().slice(0, 10));
      setStatus('SENT');
      setRemarks('');
    }
  }, [open, candidate]);

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/talent/offers', {
        candidateId: candidate?.id || selectedCandidateId,
        offeredPosition: offeredPosition.trim() || undefined,
        departmentId: departmentId || undefined,
        designationId: designationId || undefined,
        offeredAnnualCtc,
        proposedJoiningDate,
        expiresAt: expiresAt || undefined,
        status,
        remarks: remarks.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(status === 'SENT' ? 'Offer generated & sent' : 'Offer saved as draft');
      invalidateTalentQueries(queryClient);
      onClose();
    },
    onError: (err) => toast.error('Offer creation failed', getErrorMessage(err)),
  });

  const activeCandidateId = candidate?.id || selectedCandidateId;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {candidate ? `Generate Offer — ${candidate.firstName} ${candidate.lastName}` : 'Generate Job Offer'}
          </DialogTitle>
        </DialogHeader>
        <FormGrid columns={2}>
          {!candidate ? (
            <Field label="Candidate" required className="sm:col-span-2">
              <EntitySelect
                value={selectedCandidateId}
                onValueChange={setSelectedCandidateId}
                options={candidates}
                placeholder="Select candidate"
              />
            </Field>
          ) : null}
          <Field label="Offered Position" className="sm:col-span-2">
            <Input
              value={offeredPosition}
              onChange={(e) => setOfferedPosition(e.target.value)}
              placeholder="e.g. Senior Full-Stack Engineer"
            />
          </Field>
          <Field label="Department">
            <EntitySelect
              value={departmentId}
              onValueChange={setDepartmentId}
              options={departments}
              placeholder="From job opening"
              allowEmpty
              noneLabel="Use job opening department"
            />
          </Field>
          <Field label="Designation">
            <EntitySelect
              value={designationId}
              onValueChange={setDesignationId}
              options={designations}
              placeholder="From job opening"
              allowEmpty
              noneLabel="Use job opening designation"
            />
          </Field>
          <Field label="Offered Annual CTC (INR)" required>
            <Input
              type="number"
              min={1}
              value={offeredAnnualCtc}
              onChange={(e) => setOfferedAnnualCtc(e.target.value)}
              placeholder="1800000"
            />
          </Field>
          <Field label="Proposed Joining Date" required>
            <Input type="date" value={proposedJoiningDate} onChange={(e) => setProposedJoiningDate(e.target.value)} />
          </Field>
          <Field label="Offer Expiration Date">
            <Input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </Field>
          <Field label="Initial Status">
            <EntitySelect
              value={status}
              onValueChange={(v) => setStatus(v as 'SENT' | 'DRAFT')}
              options={[
                { value: 'SENT', label: 'Send immediately' },
                { value: 'DRAFT', label: 'Save as Draft' },
              ]}
            />
          </Field>
          <Field label="Remarks / Compensation Notes" className="sm:col-span-2">
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Joining bonus, relocation, probation terms…"
              className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
            />
          </Field>
        </FormGrid>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!activeCandidateId || !offeredAnnualCtc || !proposedJoiningDate || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? 'Generating…' : status === 'SENT' ? 'Issue & Send Offer' : 'Save Draft'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ConvertCandidateDialog({
  candidate,
  onClose,
}: {
  candidate: Pick<Candidate, 'id' | 'firstName' | 'lastName' | 'jobOpening' | 'offers'> | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();
  const departments = useDepartmentOptions();
  const designations = useDesignationOptions();

  const [employeeCode, setEmployeeCode] = useState('');
  const [joiningDate, setJoiningDate] = useState(todayIso());
  const [workLocation, setWorkLocation] = useState('Bengaluru HQ');
  const [departmentId, setDepartmentId] = useState('');
  const [designationId, setDesignationId] = useState('');
  const [managerId, setManagerId] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [annualCtc, setAnnualCtc] = useState('');

  useEffect(() => {
    if (candidate) {
      const latestOffer = (candidate.offers ?? [])[0] as
        | { offeredAnnualCtc?: string; proposedJoiningDate?: string; departmentId?: string; designationId?: string }
        | undefined;
      setEmployeeCode('');
      setJoiningDate(latestOffer?.proposedJoiningDate?.slice(0, 10) || todayIso());
      setWorkLocation('Bengaluru HQ');
      setDepartmentId(latestOffer?.departmentId ?? candidate.jobOpening?.departmentId ?? candidate.jobOpening?.department?.id ?? '');
      setDesignationId(latestOffer?.designationId ?? candidate.jobOpening?.designation?.id ?? '');
      setManagerId('');
      setWorkEmail('');
      setAnnualCtc(latestOffer?.offeredAnnualCtc ? String(Math.round(Number(latestOffer.offeredAnnualCtc))) : '');
    }
  }, [candidate]);

  const mutation = useMutation({
    mutationFn: () =>
      api.post<{ id: string; employeeCode: string }>(`/talent/candidates/${candidate!.id}/convert`, {
        employeeCode: employeeCode.trim() || undefined,
        joiningDate,
        workLocation: workLocation.trim(),
        departmentId: departmentId || undefined,
        designationId: designationId || undefined,
        reportingManagerId: managerId || undefined,
        workEmail: workEmail.trim() || undefined,
        annualCtc: annualCtc || undefined,
      }),
    onSuccess: (created) => {
      toast.success(
        `Converted to Employee ${created.employeeCode}`,
        'User account, leave balances, and onboarding checklist initialized.',
      );
      invalidateTalentQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => toast.error('Conversion failed', getErrorMessage(err)),
  });

  return (
    <Dialog open={Boolean(candidate)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            Hire & Convert {candidate?.firstName} {candidate?.lastName} to Employee
          </DialogTitle>
        </DialogHeader>
        <FormGrid columns={2}>
          <Field label="Employee ID (auto-generated if blank)">
            <Input
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
              placeholder="Auto (e.g. WOS-0010)"
            />
          </Field>
          <Field label="Joining Date" required>
            <Input type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
          </Field>
          <Field label="Department">
            <EntitySelect
              value={departmentId}
              onValueChange={setDepartmentId}
              options={departments}
              placeholder="From job opening"
              allowEmpty
              noneLabel="Use job opening department"
            />
          </Field>
          <Field label="Designation">
            <EntitySelect
              value={designationId}
              onValueChange={setDesignationId}
              options={designations}
              placeholder="From job opening"
              allowEmpty
              noneLabel="Use job opening designation"
            />
          </Field>
          <Field label="Reporting Manager">
            <EntitySelect
              value={managerId}
              onValueChange={setManagerId}
              options={employees}
              placeholder="Select manager"
              allowEmpty
              noneLabel="No manager assigned"
            />
          </Field>
          <Field label="Work Location" required>
            <Input value={workLocation} onChange={(e) => setWorkLocation(e.target.value)} />
          </Field>
          <Field label="Work Email (auto-generated if blank)">
            <Input
              type="email"
              value={workEmail}
              onChange={(e) => setWorkEmail(e.target.value)}
              placeholder="firstname.lastname@workforceos.in"
            />
          </Field>
          <Field label="Initial Annual CTC (INR)">
            <Input
              type="number"
              value={annualCtc}
              onChange={(e) => setAnnualCtc(e.target.value)}
              placeholder="From accepted offer"
            />
          </Field>
        </FormGrid>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!joiningDate || !workLocation.trim() || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Converting…' : 'Convert & Start Onboarding'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
