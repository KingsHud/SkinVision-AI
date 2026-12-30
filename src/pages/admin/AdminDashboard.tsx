import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Settings, Edit, Trash2, Users, ShieldCheck, ScanLine, Activity, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { API_URL } from '../../lib/api';

interface User {
  id: string;
  name: string;
  email: string;
  dateJoined: string;
  isAdmin: boolean;
}

interface Analysis {
  id: string;
  userId: string | null;
  userName: string;
  date: string;
  riskLevel: 'low' | 'medium' | 'high' | 'unknown';
  riskScore: number | null;
  label: string;
}

const AdminDashboard: React.FC = () => {
  const { fetchUsers, deleteUser, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'analyses'>('overview');
  const [usersData, setUsersData] = useState<User[]>([]);
  const [analysesData, setAnalysesData] = useState<Analysis[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  // Form state for editing
  const [modalOpen, setModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({ name: '', email: '', isAdmin: false });

  // Load users
  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const users = await fetchUsers();
      const formattedUsers = users.map((u: any) => ({
        id: u.id,
        name: u.fullname || u.name,
        email: u.email,
        isAdmin: u.isAdmin || false,
        dateJoined: u.dateJoined ? new Date(u.dateJoined).toLocaleDateString() : 'N/A',
      }));
      setUsersData(formattedUsers);
    } catch (err) {
      toast.error('Failed to fetch users');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // Close the edit window with the Escape key
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setModalOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  // Delete user
  const handleDeleteUser = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this user?')) return;
    try {
      await deleteUser(id);
      setUsersData(usersData.filter(u => u.id !== id));
      toast.success('User deleted successfully');
    } catch {
      toast.error('Failed to delete user');
    }
  };

  // Open modal for editing only
  const handleOpenModal = (user: User) => {
    setEditUser(user);
    setFormData({ name: user.name, email: user.email, isAdmin: user.isAdmin });
    setModalOpen(true);
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  // Submit edit
  const handleSubmit = async () => {
    if (!editUser) return;
    try {
      // The backend expects "fullname"
      const payload = { fullname: formData.name, email: formData.email, isAdmin: formData.isAdmin };
      await updateUser(editUser.id, payload);
      toast.success('User updated successfully');
      setModalOpen(false);
      await loadUsers();
    } catch (err: any) {
      toast.error(err.message || 'Error updating user');
    }
  };

  // Load analyses
  const loadAnalyses = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/admin/analyses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = await res.json();
      setAnalysesData(data.map((a: any) => ({
        id: a.id,
        userId: a.userId ?? null,
        userName: a.userName || 'Unknown',
        date: a.date ? new Date(a.date).toLocaleDateString() : 'N/A',
        riskLevel: ['high', 'medium', 'low'].includes(a.riskLevel) ? a.riskLevel : 'unknown',
        riskScore: typeof a.riskScore === 'number' ? a.riskScore : null,
        label: a.label || 'Unknown',
      })));
    } catch {
      toast.error('Failed to fetch analyses');
    }
  };

  // Load analyses on first visit (so the Overview counts are filled in)
  // and again whenever the Analyses tab is opened
  useEffect(() => {
    if (activeTab === 'overview' || activeTab === 'analyses') loadAnalyses();
  }, [activeTab]);

  // Overview counts
const totalUsers = usersData.length;
const totalAdmins = usersData.filter(u => u.isAdmin).length;
const totalAnalyses = analysesData.length;
const riskCounts = {
  low: analysesData.filter(a => a.riskLevel === 'low').length,
  medium: analysesData.filter(a => a.riskLevel === 'medium').length,
  high: analysesData.filter(a => a.riskLevel === 'high').length,
};

  const tabs: { id: 'overview' | 'users' | 'analyses'; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'users', label: 'Users' },
    { id: 'analyses', label: 'Analyses' },
  ];

  const stats = [
    { label: 'Total Users', value: totalUsers, icon: Users, tone: 'bg-primary/10 text-primary' },
    { label: 'Total Admins', value: totalAdmins, icon: ShieldCheck, tone: 'bg-accent/10 text-accent' },
    { label: 'Total Analyses', value: totalAnalyses, icon: ScanLine, tone: 'bg-secondary/10 text-secondary' },
  ];

  return (
    <div className="pb-8 pt-6">
      <div className="container-custom">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="mb-2 text-3xl font-bold">Admin Dashboard</h1>
            <p className="mb-0 text-text-light">Manage users, analyses, and system settings</p>
          </div>
          <Link to="/account" className="btn-outline">
            <Settings size={16} aria-hidden="true" /> System Settings
          </Link>
        </div>

        {/* Tabs */}
        <div className="segmented mb-6" role="tablist" aria-label="Admin sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={activeTab === t.id ? 'segment-active' : 'segment'}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {stats.map(({ label, value, icon: Icon, tone }) => (
              <div key={label} className="card flex items-center gap-4 p-5">
                <span className={`icon-bubble h-12 w-12 ${tone}`}>
                  <Icon size={22} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="mb-0.5 font-sans text-sm font-semibold text-text-light">{label}</h3>
                  <p className="mb-0 font-display text-3xl font-bold text-text">{value}</p>
                </div>
              </div>
            ))}
            <div className="card p-5">
              <div className="mb-3 flex items-center gap-3">
                <span className="icon-bubble h-10 w-10 bg-warning/10 text-warning">
                  <Activity size={20} aria-hidden="true" />
                </span>
                <h3 className="mb-0 font-sans text-sm font-semibold text-text-light">Risk Summary</h3>
              </div>
              <p className="mb-1 flex items-center justify-between">
                <span className="text-text-light">High risk</span>
                <span className="font-display text-lg font-bold text-error">{riskCounts.high}</span>
              </p>
              <p className="mb-1 flex items-center justify-between">
                <span className="text-text-light">Medium risk</span>
                <span className="font-display text-lg font-bold text-warning">{riskCounts.medium}</span>
              </p>
              <p className="mb-0 flex items-center justify-between">
                <span className="text-text-light">Low risk</span>
                <span className="font-display text-lg font-bold text-success">{riskCounts.low}</span>
              </p>
            </div>
          </div>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="card p-0">
            <h2 className="mb-0 px-6 pb-4 pt-6 text-xl font-semibold">All Users</h2>
            {loadingUsers ? (
              <p className="px-6 pb-6 text-text-light">Loading users…</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Date Joined</th>
                      <th scope="col">Admin</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersData.map((u) => (
                      <tr key={u.id}>
                        <td className="font-semibold">{u.name}</td>
                        <td className="text-text-light">{u.email}</td>
                        <td className="whitespace-nowrap text-text-light">{u.dateJoined}</td>
                        <td>
                          <span className={`chip border ${u.isAdmin ? 'border-accent/30 bg-accent/10 text-accent' : 'border-line bg-muted text-text-light'}`}>
                            {u.isAdmin ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenModal(u)}
                              className="btn-ghost min-h-[40px] px-3 text-primary"
                              aria-label={`Edit ${u.name}`}
                            >
                              <Edit size={16} aria-hidden="true" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u.id)}
                              className="btn-ghost min-h-[40px] px-3 text-error hover:text-error"
                              aria-label={`Delete ${u.name}`}
                            >
                              <Trash2 size={16} aria-hidden="true" /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Analyses Tab */}
        {activeTab === 'analyses' && (
          <div className="card p-0">
            <h2 className="mb-0 px-6 pb-4 pt-6 text-xl font-semibold">Analyses</h2>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">User</th>
                    <th scope="col">Date</th>
                    <th scope="col">Risk Level</th>
                    <th scope="col">Risk Score</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {analysesData.map((a) => (
                    <tr key={a.id}>
                      <td className="font-semibold">{a.userName}</td>
                      <td className="whitespace-nowrap text-text-light">{a.date}</td>
                      <td>
                        <span
                          className={`chip border ${
                            a.riskLevel === 'high'
                              ? 'border-error/25 bg-error/10 text-error'
                              : a.riskLevel === 'medium'
                              ? 'border-warning/30 bg-warning/10 text-warning'
                              : a.riskLevel === 'low'
                              ? 'border-success/25 bg-success/10 text-success'
                              : 'border-line bg-muted text-text-light'
                          }`}
                        >
                          {a.riskLevel === 'unknown' ? 'Unknown' : a.riskLevel[0].toUpperCase() + a.riskLevel.slice(1)}
                        </span>
                      </td>
                      <td className="tabular-nums">{a.riskScore !== null ? `${a.riskScore.toFixed(1)}%` : 'N/A'}</td>
                      <td>{a.label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {modalOpen && editUser && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center overscroll-contain bg-black/50 p-4 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-user-title"
              className="glass w-full max-w-md rounded-panel p-6 sm:p-8"
              style={{ background: 'rgb(var(--color-surface) / 0.96)' }}
            >
              <div className="mb-5 flex items-center justify-between">
                <h3 id="edit-user-title" className="mb-0 text-xl font-semibold">Edit User</h3>
                <button type="button" onClick={() => setModalOpen(false)} className="btn-ghost h-11 w-11 p-0" aria-label="Close">
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <label htmlFor="edit-name" className="field-label">Full Name</label>
              <input id="edit-name" type="text" name="name" placeholder="Full Name" value={formData.name} onChange={handleFormChange} className="input mb-4 w-full" autoFocus />
              <label htmlFor="edit-email" className="field-label">Email</label>
              <input id="edit-email" type="email" name="email" placeholder="Email" value={formData.email} onChange={handleFormChange} className="input mb-4 w-full" />
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 font-semibold text-text">
                <input type="checkbox" name="isAdmin" checked={formData.isAdmin} onChange={handleFormChange} className="h-5 w-5 accent-[rgb(var(--color-primary))]" />
                Is Admin
              </label>
              <div className="mt-6 flex justify-end gap-2">
                <button type="button" className="btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="button" className="btn-primary" onClick={handleSubmit}>Update</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
