'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  bulkImportStudents,
  createUser,
  listUsers,
  updateUserStatus,
} from '@/lib/auth-client';
import styles from './UsersAdmin.module.css';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'student', label: 'Students' },
  { id: 'faculty', label: 'Faculty' },
  { id: 'admin', label: 'Admins' },
];

function parseCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) {
    throw new Error('CSV is empty');
  }

  const header = lines[0].toLowerCase();
  const hasHeader =
    header.includes('email') && header.includes('name') && header.includes('password');
  const rows = hasHeader ? lines.slice(1) : lines;

  return rows.map((line, index) => {
    const parts = line.split(',').map((part) => part.trim());
    if (parts.length < 3) {
      throw new Error(`Row ${index + 1}: expected email,fullName,password`);
    }
    const [email, fullName, password] = parts;
    return { email, fullName, password };
  });
}

export default function UsersAdmin() {
  const [filter, setFilter] = useState('all');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'student',
  });
  const [creating, setCreating] = useState(false);

  const [csvText, setCsvText] = useState(
    'email,fullName,password\nnew.student@activeenglish.in,New Student,Student123!',
  );
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const role = filter === 'all' ? undefined : filter;
      const data = await listUsers(role);
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    return {
      total: users.length,
      active: users.filter((u) => u.status === 'active').length,
    };
  }, [users]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setCreating(true);
    setMessage('');
    setError('');
    try {
      await createUser(form);
      setForm({ fullName: '', email: '', password: '', role: 'student' });
      setMessage('User created');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (user) => {
    setMessage('');
    setError('');
    const next = user.status === 'active' ? 'inactive' : 'active';
    try {
      await updateUserStatus(user.id, next);
      setMessage(`${user.email} set to ${next}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleImport = async (event) => {
    event.preventDefault();
    setImporting(true);
    setMessage('');
    setError('');
    try {
      const students = parseCsv(csvText);
      const result = await bulkImportStudents(students);
      setMessage(
        `Imported ${result.created.length} student(s). Skipped ${result.skipped.length}.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.navRow}>
        <Link href="/admin" className={styles.navLink}>
          Overview
        </Link>
        <Link href="/admin/users" className={`${styles.navLink} ${styles.navLinkActive}`}>
          Users
        </Link>
        <Link href="/admin/papers" className={styles.navLink}>
          Papers
        </Link>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.filters}>
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.filterBtn} ${filter === item.id ? styles.filterBtnActive : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className={styles.hint}>
          Showing {counts.total} · {counts.active} active
        </p>
      </div>

      {error ? <p className={`${styles.message} ${styles.messageErr}`}>{error}</p> : null}
      {message ? <p className={`${styles.message} ${styles.messageOk}`}>{message}</p> : null}

      <div className={styles.panels}>
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>All users</h2>
          {loading ? (
            <p className={styles.hint}>Loading…</p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.fullName}</td>
                    <td>{user.email}</td>
                    <td>{user.role}</td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          user.status === 'active' ? styles.badgeActive : styles.badgeInactive
                        }`}
                      >
                        {user.status}
                      </span>
                    </td>
                    <td>
                      {user.role === 'admin' ? (
                        <span className={styles.hint}>Protected</span>
                      ) : (
                        <button
                          type="button"
                          className={user.status === 'active' ? styles.dangerBtn : styles.ghostBtn}
                          onClick={() => handleToggleStatus(user)}
                        >
                          {user.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div style={{ display: 'grid', gap: 16 }}>
          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>Create user</h2>
            <form className={styles.form} onSubmit={handleCreate}>
              <div className={styles.field}>
                <label htmlFor="fullName">Full name</label>
                <input
                  id="fullName"
                  value={form.fullName}
                  onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                  required
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  required
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="password">Temp password</label>
                <input
                  id="password"
                  type="text"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  minLength={8}
                  required
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="role">Role</label>
                <select
                  id="role"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                </select>
              </div>
              <button type="submit" className={styles.primaryBtn} disabled={creating}>
                {creating ? 'Creating…' : 'Create user'}
              </button>
            </form>
          </section>

          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>Bulk import students (CSV)</h2>
            <p className={styles.hint}>
              Format: <code>email,fullName,password</code> — one student per line. Header row optional.
            </p>
            <form className={styles.form} onSubmit={handleImport}>
              <div className={styles.field}>
                <label htmlFor="csv">CSV</label>
                <textarea
                  id="csv"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className={styles.primaryBtn} disabled={importing}>
                {importing ? 'Importing…' : 'Import students'}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
