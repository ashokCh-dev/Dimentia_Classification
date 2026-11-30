import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Pencil, Plus, Mic, History, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

export interface Patient {
  id: number;
  patient_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: "Male" | "Female" | "Other";
  phone: string | null;
  email: string | null;
  education_level: string | null;
  medical_history: string | null;
  notes: string | null;
  updated_at: string;
}

interface NLPAnalysis {
  analysis_id: string;
  prediction: number;
  confidence_score: number;
  risk_level: string;
  word_count: number;
  created_at: string;
}

interface PatientForm {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  phone: string;
  email: string;
  education_level: string;
  medical_history: string;
  notes: string;
}

const emptyForm: PatientForm = {
  first_name: "",
  last_name: "",
  date_of_birth: "",
  gender: "",
  phone: "",
  email: "",
  education_level: "",
  medical_history: "",
  notes: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s-]{7,20}$/;

export const validatePatientForm = (form: PatientForm): Record<string, string> => {
  const errors: Record<string, string> = {};
  if (!form.first_name.trim()) errors.first_name = "First name is required";
  else if (form.first_name.trim().length > 50) errors.first_name = "First name must be at most 50 characters";
  if (!form.last_name.trim()) errors.last_name = "Last name is required";
  else if (form.last_name.trim().length > 50) errors.last_name = "Last name must be at most 50 characters";
  if (!form.date_of_birth) errors.date_of_birth = "Date of birth is required";
  else if (new Date(form.date_of_birth) > new Date()) errors.date_of_birth = "Date of birth cannot be in the future";
  if (!form.gender) errors.gender = "Gender is required";
  if (form.email && !EMAIL_RE.test(form.email)) errors.email = "Please enter a valid email address";
  if (form.phone && !PHONE_RE.test(form.phone)) errors.phone = "Please enter a valid phone number";
  return errors;
};

const toPayload = (form: PatientForm) => {
  const orNull = (v: string) => (v.trim() ? v.trim() : null);
  return {
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    date_of_birth: `${form.date_of_birth}T00:00:00`,
    gender: form.gender,
    phone: orNull(form.phone),
    email: orNull(form.email),
    education_level: orNull(form.education_level),
    medical_history: orNull(form.medical_history),
    notes: orNull(form.notes),
  };
};

const fromPatient = (p: Patient): PatientForm => ({
  first_name: p.first_name,
  last_name: p.last_name,
  date_of_birth: p.date_of_birth.slice(0, 10),
  gender: p.gender,
  phone: p.phone ?? "",
  email: p.email ?? "",
  education_level: p.education_level ?? "",
  medical_history: p.medical_history ?? "",
  notes: p.notes ?? "",
});

const apiErrorMessage = (error: any): string => {
  if (!error?.response) return "Network error: unable to reach the server. Please try again.";
  const detail = error.response.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail.map((d: any) => `${d.loc?.slice(-1)[0] ?? "field"}: ${d.msg}`).join("; ");
  }
  return `Request failed with status ${error.response.status}`;
};

const Patients = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState<PatientForm>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [historyFor, setHistoryFor] = useState<Patient | null>(null);
  const [history, setHistory] = useState<NLPAnalysis[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadPatients = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await axios.get<Patient[]>("/patients");
      setPatients(res.data);
    } catch (error) {
      setLoadError(apiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setSubmitError(null);
    setDialogOpen(true);
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setForm(fromPatient(p));
    setErrors({});
    setSubmitError(null);
    setDialogOpen(true);
  };

  const openHistory = async (p: Patient) => {
    setHistoryFor(p);
    setHistory([]);
    setHistoryError(null);
    try {
      const res = await axios.get<NLPAnalysis[]>(`/nlp/analyses/${p.patient_id}`);
      setHistory(res.data);
    } catch (error) {
      setHistoryError(apiErrorMessage(error));
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validatePatientForm(form);
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setIsSaving(true);
    setSubmitError(null);
    try {
      if (editing) {
        await axios.put(`/patients/${editing.patient_id}`, toPayload(form));
        toast({ title: "Patient updated", description: `${form.first_name} ${form.last_name} was updated.` });
      } else {
        const res = await axios.post<Patient>("/patients", toPayload(form));
        toast({ title: "Patient added", description: `Created patient ${res.data.patient_id}.` });
      }
      setDialogOpen(false);
      await loadPatients();
    } catch (error) {
      setSubmitError(apiErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const fieldError = (name: keyof PatientForm) =>
    errors[name] ? (
      <p className="text-sm text-red-600" data-testid={`error-${name}`}>
        {errors[name]}
      </p>
    ) : null;

  return (
    <div className="min-h-screen bg-gradient-calm">
      <div className="border-b border-border/50 bg-white/80 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Button variant="ghost" onClick={() => navigate("/dashboard")} data-testid="back-to-dashboard">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Dashboard
          </Button>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Users className="h-5 w-5" /> Patients
          </h1>
          <Button onClick={openCreate} data-testid="add-patient-button">
            <Plus className="h-4 w-4 mr-2" />
            Add Patient
          </Button>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <Card className="border-border/50 shadow-card">
          <CardHeader>
            <CardTitle>Your patients</CardTitle>
            <CardDescription>Add, edit and assess the patients assigned to you.</CardDescription>
          </CardHeader>
          <CardContent>
            {loadError && (
              <Alert variant="destructive" className="mb-4" data-testid="patients-load-error">
                <AlertDescription className="flex items-center justify-between gap-4">
                  <span>{loadError}</span>
                  <Button size="sm" variant="outline" onClick={loadPatients} data-testid="retry-load-patients">
                    <RefreshCw className="h-4 w-4 mr-1" /> Retry
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {isLoading ? (
              <p className="text-muted-foreground" data-testid="patients-loading">Loading patients...</p>
            ) : !loadError && patients.length === 0 ? (
              <p className="text-muted-foreground" data-testid="patients-empty">
                No patients yet. Click "Add Patient" to create one.
              </p>
            ) : (
              patients.length > 0 && (
                <Table data-testid="patients-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Date of birth</TableHead>
                      <TableHead>Gender</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {patients.map((p) => (
                      <TableRow key={p.patient_id} data-testid={`patient-row-${p.patient_id}`}>
                        <TableCell><Badge variant="outline">{p.patient_id}</Badge></TableCell>
                        <TableCell data-testid="patient-name">{p.first_name} {p.last_name}</TableCell>
                        <TableCell data-testid="patient-dob">{p.date_of_birth.slice(0, 10)}</TableCell>
                        <TableCell data-testid="patient-gender">{p.gender}</TableCell>
                        <TableCell data-testid="patient-email">{p.email ?? "—"}</TableCell>
                        <TableCell className="text-right space-x-2 whitespace-nowrap">
                          <Button size="sm" variant="outline" onClick={() => openEdit(p)} data-testid="edit-patient">
                            <Pencil className="h-4 w-4 mr-1" /> Edit
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openHistory(p)} data-testid="view-history">
                            <History className="h-4 w-4 mr-1" /> History
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => navigate(`/assessment/cookie-theft?patient=${p.patient_id}`)}
                            data-testid="assess-patient"
                          >
                            <Mic className="h-4 w-4 mr-1" /> Assess
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create / edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" data-testid="patient-dialog">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit patient ${editing.patient_id}` : "Add patient"}</DialogTitle>
            <DialogDescription>Fields marked * are required.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} noValidate className="space-y-3" data-testid="patient-form">
            {submitError && (
              <Alert variant="destructive" data-testid="patient-submit-error">
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="first_name">First name *</Label>
                <Input id="first_name" name="first_name" value={form.first_name} onChange={handleChange} maxLength={50} />
                {fieldError("first_name")}
              </div>
              <div className="space-y-1">
                <Label htmlFor="last_name">Last name *</Label>
                <Input id="last_name" name="last_name" value={form.last_name} onChange={handleChange} maxLength={50} />
                {fieldError("last_name")}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="date_of_birth">Date of birth *</Label>
                <Input id="date_of_birth" name="date_of_birth" type="date" value={form.date_of_birth} onChange={handleChange} />
                {fieldError("date_of_birth")}
              </div>
              <div className="space-y-1">
                <Label htmlFor="gender">Gender *</Label>
                <select
                  id="gender"
                  name="gender"
                  value={form.gender}
                  onChange={handleChange}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">Select...</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
                {fieldError("gender")}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" name="phone" value={form.phone} onChange={handleChange} maxLength={20} />
                {fieldError("phone")}
              </div>
              <div className="space-y-1">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" value={form.email} onChange={handleChange} />
                {fieldError("email")}
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="education_level">Education level</Label>
              <Input id="education_level" name="education_level" value={form.education_level} onChange={handleChange} maxLength={50} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="medical_history">Medical history</Label>
              <Textarea id="medical_history" name="medical_history" value={form.medical_history} onChange={handleChange} rows={2} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" name="notes" value={form.notes} onChange={handleChange} rows={2} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} data-testid="cancel-patient">
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} data-testid="save-patient">
                {isSaving ? "Saving..." : editing ? "Save changes" : "Create patient"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Analysis history dialog */}
      <Dialog open={!!historyFor} onOpenChange={(open) => !open && setHistoryFor(null)}>
        <DialogContent className="max-w-lg" data-testid="history-dialog">
          <DialogHeader>
            <DialogTitle>Analysis history – {historyFor?.patient_id}</DialogTitle>
            <DialogDescription>Cookie Theft speech analyses saved for this patient.</DialogDescription>
          </DialogHeader>
          {historyError ? (
            <Alert variant="destructive" data-testid="history-error">
              <AlertDescription>{historyError}</AlertDescription>
            </Alert>
          ) : history.length === 0 ? (
            <p className="text-muted-foreground" data-testid="history-empty">No analyses saved yet.</p>
          ) : (
            <ul className="space-y-2" data-testid="history-list">
              {history.map((a) => (
                <li key={a.analysis_id} className="border rounded p-2 text-sm" data-testid={`history-item-${a.analysis_id}`}>
                  <strong>{a.analysis_id}</strong> · risk <span data-testid="history-risk">{a.risk_level}</span> ·{" "}
                  {a.word_count} words · {new Date(a.created_at).toLocaleString()}
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Patients;
