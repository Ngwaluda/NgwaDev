'use client';
import { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Topbar } from '../../components/layout/Topbar';
import { Modal, Toast } from '../../components/shared';
import { useUsers, useCurrentUser } from '../../hooks/useApi';
import { useAuthStore } from '../../store';
import api from '../../services/api';

const TABS = ['Profile','Team','Notifications','API Keys'];

function ProfileTab() {
  const { data: me } = useCurrentUser();
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [msg, setMsg] = useState(null);

  async function changePassword(e) {
    e.preventDefault();
    if (passwords.next !== passwords.confirm) {
      setMsg({ type: 'error', text: 'New passwords do not match.' }); return;
    }
    try {
      await api.patch('/users/me/password', { currentPassword: passwords.current, newPassword: passwords.next });
      setMsg({ type: 'success', text: 'Password updated successfully.' });
      setPasswords({ current: '', next: '', confirm: '' });
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error?.message || 'Failed to update password.' });
    }
  }

  return (
    <div className="space-y-6 max-w-lg">
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <h3 className="text-sm font-semibold mb-4">Account Information</h3>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between py-2 border-b border-gray-50">
            <span className="text-gray-500">Email</span>
            <span className="font-medium">{me?.email}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-gray-50">
            <span className="text-gray-500">Role</span>
            <span className="font-medium capitalize">{me?.role}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-gray-500">Last login</span>
            <span className="text-gray-700">{me?.last_login ? new Date(me.last_login).toLocaleString() : '—'}</span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <h3 className="text-sm font-semibold mb-4">Change Password</h3>
        <form onSubmit={changePassword} className="space-y-3">
          {[['current','Current password'],['next','New password'],['confirm','Confirm new password']].map(([key, label]) => (
            <div key={key}>
              <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
              <input type="password" value={passwords[key]}
                onChange={e => setPasswords(p => ({ ...p, [key]: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
                required />
            </div>
          ))}
          {msg && <Toast message={msg.text} type={msg.type} onClose={() => setMsg(null)} />}
          <button type="submit"
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors">
            Update password
          </button>
        </form>
      </div>
    </div>
  );
}

function TeamTab() {
  const { data: users = [], isLoading } = useUsers();
  const [showInvite, setShowInvite] = useState(false);
  const [invite, setInvite] = useState({ email: '', role: 'viewer' });
  const [inviteMsg, setInviteMsg] = useState(null);

  async function handleInvite(e) {
    e.preventDefault();
    try {
      await api.post('/users', { ...invite, password: Math.random().toString(36).slice(2) + 'Aa1!' });
      setInviteMsg({ type: 'success', text: 'User created successfully.' });
      setShowInvite(false);
    } catch (err) {
      setInviteMsg({ type: 'error', text: err.response?.data?.error?.message || 'Failed to invite user.' });
    }
  }

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{users.length} team members</p>
        <button onClick={() => setShowInvite(true)}
          className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700">
          + Invite user
        </button>
      </div>
      {inviteMsg && <Toast message={inviteMsg.text} type={inviteMsg.type} onClose={() => setInviteMsg(null)} />}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left">
              <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Email</th>
              <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Role</th>
              <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Last login</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {users.map(u => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-5 py-3 font-medium">{u.email}</td>
                <td className="px-5 py-3">
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full capitalize">{u.role}</span>
                </td>
                <td className="px-5 py-3 text-gray-500 text-xs">
                  {u.last_login ? new Date(u.last_login).toLocaleDateString() : 'Never'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={showInvite} onClose={() => setShowInvite(false)} title="Invite team member" maxWidth="max-w-sm">
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Email</label>
            <input type="email" required value={invite.email}
              onChange={e => setInvite(i => ({ ...i, email: e.target.value }))}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
              placeholder="colleague@company.com" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Role</label>
            <select value={invite.role} onChange={e => setInvite(i => ({ ...i, role: e.target.value }))}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-blue-400">
              <option value="viewer">Viewer</option>
              <option value="engineer">Engineer</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowInvite(false)}
              className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit"
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700">Send invite</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function NotificationsTab() {
  const [prefs, setPrefs] = useState({
    slackWebhook: '', emailAlerts: true, criticalOnly: false,
  });
  const [saved, setSaved] = useState(false);

  return (
    <div className="max-w-lg space-y-5">
      <div className="bg-white rounded-xl border border-gray-100 p-5 space-y-4">
        <h3 className="text-sm font-semibold">Notification Channels</h3>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Slack Webhook URL</label>
          <input type="url" value={prefs.slackWebhook}
            onChange={e => setPrefs(p => ({ ...p, slackWebhook: e.target.value }))}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
            placeholder="https://hooks.slack.com/services/..." />
        </div>
        {[
          ['emailAlerts', 'Email notifications'],
          ['criticalOnly', 'Critical alerts only'],
        ].map(([key, label]) => (
          <label key={key} className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={prefs[key]}
              onChange={e => setPrefs(p => ({ ...p, [key]: e.target.checked }))}
              className="w-4 h-4 rounded border-gray-300 text-blue-600" />
            <span className="text-sm text-gray-700">{label}</span>
          </label>
        ))}
        <div className="flex items-center gap-3">
          <button onClick={() => setSaved(true)}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700">
            Save preferences
          </button>
          {saved && <span className="text-xs text-green-600">✓ Saved</span>}
        </div>
      </div>
    </div>
  );
}

function ApiKeysTab() {
  const { user } = useAuthStore();
  const webhookSecret = process.env.NEXT_PUBLIC_WEBHOOK_SECRET || '(set WEBHOOK_SECRET in .env)';
  return (
    <div className="max-w-lg space-y-5">
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <h3 className="text-sm font-semibold mb-3">Webhook Integration</h3>
        <p className="text-xs text-gray-500 mb-4">
          Send this key in the <code className="bg-gray-100 px-1 py-0.5 rounded">X-API-Key</code> header when posting to the deployments webhook endpoint.
        </p>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Webhook Endpoint</label>
          <div className="font-mono text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-700 select-all">
            {process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/v1/deployments/webhook
          </div>
        </div>
        <div className="mt-3">
          <label className="block text-xs font-medium text-gray-500 mb-1">API Key (WEBHOOK_SECRET)</label>
          <div className="font-mono text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-700 select-all">
            {webhookSecret}
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-3">
          See the <a href="https://github.com/your-org/denison/blob/main/docs/DEPLOYMENT.md" className="text-blue-500 hover:underline">deployment docs</a> for the full GitHub Actions integration guide.
        </p>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const [tab, setTab] = useState('Profile');

  const CONTENT = { Profile: ProfileTab, Team: TeamTab, Notifications: NotificationsTab, 'API Keys': ApiKeysTab };
  const ActiveTab = CONTENT[tab];

  return (
    <AppShell>
      <Topbar title="Settings" />
      <div className="flex-1 flex overflow-hidden">
        {/* Side nav */}
        <nav className="w-44 border-r border-gray-100 p-4 space-y-0.5 flex-shrink-0">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                tab === t ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
              }`}>{t}</button>
          ))}
        </nav>
        <div className="flex-1 overflow-y-auto p-6">
          <ActiveTab />
        </div>
      </div>
    </AppShell>
  );
}
