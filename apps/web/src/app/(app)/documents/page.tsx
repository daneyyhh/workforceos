'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { EmployeeDocument } from '@/lib/types';
import type { PaginationMeta } from '@workforceos/shared';

const CATEGORIES = [
  'RESUME',
  'IDENTITY',
  'CONTRACT',
  'CERTIFICATE',
  'OFFER_LETTER',
  'APPOINTMENT_LETTER',
  'EXPERIENCE_LETTER',
  'RELIEVING_LETTER',
  'POLICY',
  'OTHER',
];

export default function DocumentsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canCreate = Boolean(hasPermission(me, 'documents', 'CREATE'));
  const canDelete = Boolean(hasPermission(me, 'documents', 'DELETE'));
  const isAllScope = hasPermission(me, 'documents', 'CREATE') === 'ALL';

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('IDENTITY');
  const [employeeId, setEmployeeId] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeDocument | null>(null);

  const query = useQuery({
    queryKey: ['documents', page, debounced, categoryFilter],
    queryFn: async () => {
      const res = await api.get<EmployeeDocument[]>('/documents', {
        page,
        limit: 20,
        search: debounced || undefined,
        category: categoryFilter || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Select a file');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', title);
      fd.append('category', category);
      if (isAllScope && employeeId) fd.append('employeeId', employeeId);
      if (expiryDate) fd.append('expiryDate', expiryDate);
      return api.upload('/documents/upload', fd);
    },
    onSuccess: () => {
      toast.success('Document stored securely');
      setUploadOpen(false);
      setTitle('');
      setFile(null);
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (err) => toast.error('Upload failed', getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/documents/${id}`),
    onSuccess: () => {
      toast.success('Document removed');
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (err) => toast.error('Delete failed', getErrorMessage(err)),
  });

  async function signedDownload(doc: EmployeeDocument) {
    try {
      const res = await api.get<{ url: string }>(`/documents/${doc.id}/download-url`);
      window.open(res.data.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error('Download link failed', getErrorMessage(err));
    }
  }

  const columns: Column<EmployeeDocument>[] = [
    {
      key: 'title',
      header: 'Document',
      render: (r) => (
        <div>
          <p className="font-medium">{r.title}</p>
          <p className="text-2xs text-muted-foreground">
            {r.fileName} · {(r.fileSizeBytes / 1024).toFixed(1)} KB
          </p>
        </div>
      ),
    },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (r.employee ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})` : 'Company'),
    },
    { key: 'category', header: 'Category', render: (r) => <Badge variant="outline">{r.category}</Badge> },
    { key: 'expiryDate', header: 'Expiry', render: (r) => formatDate(r.expiryDate) },
    { key: 'createdAt', header: 'Uploaded', render: (r) => formatDate(r.createdAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" onClick={() => void signedDownload(r)}>
            <Download className="h-3.5 w-3.5" /> Signed link
          </Button>
          {canDelete ? (
            <Button variant="ghost" size="icon-sm" className="text-danger" onClick={() => setDeleteTarget(r)}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Operations"
        title="Document Management"
        description="Private object storage with magic-byte verification and short-lived signed download links."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setUploadOpen(true)}>
              <Plus className="h-4 w-4" /> Upload document
            </Button>
          ) : null
        }
      />

      <Card>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search documents…" />
          <EntitySelect
            value={categoryFilter}
            onValueChange={setCategoryFilter}
            options={CATEGORIES.map((c) => ({ value: c, label: c.replaceAll('_', ' ') }))}
            placeholder="All categories"
            allowEmpty
            className="w-48"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No documents uploaded yet"
        />
      </Card>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Upload private document</DialogTitle></DialogHeader>
          <FormGrid columns={1}>
            <Field label="Document title" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="PAN Card / Offer Letter" />
            </Field>
            <Field label="Category" required>
              <EntitySelect
                value={category}
                onValueChange={setCategory}
                options={CATEGORIES.map((c) => ({ value: c, label: c.replaceAll('_', ' ') }))}
              />
            </Field>
            {isAllScope ? (
              <Field label="Employee">
                <EntitySelect value={employeeId} onValueChange={setEmployeeId} options={employees} placeholder="Current employee" allowEmpty />
              </Field>
            ) : null}
            <Field label="Expiry date (optional)">
              <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </Field>
            <Field label="File (PDF, PNG, JPG, DOCX, CSV — max 10MB)" required>
              <Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button disabled={!title.trim() || !file || uploadMutation.isPending} onClick={() => uploadMutation.mutate()}>
              {uploadMutation.isPending ? 'Uploading…' : 'Upload securely'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.title ?? 'document'}?`}
        destructive
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleteTarget) await deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </div>
  );
}
