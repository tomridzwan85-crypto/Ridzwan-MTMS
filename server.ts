import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  AccountRequestType,
  AuthSession,
  ClinicalUserRole,
  UserRole,
} from './src/types/auth.ts';
import type { MtmsDatabase } from './src/types/index.ts';
import {
  extractBearerToken,
  isAdminSetupRequired,
  isRoleAllowedForStaffVerify,
  signAuthToken,
  verifyAuthToken,
} from './server/auth.ts';
import {
  authenticateOnServer,
  commitClientDatabaseUpdate,
  createManualServerBackup,
  createPersistedAuthSession,
  exportSqliteDatabaseBuffer,
  exportSqliteZipBuffer,
  getAuthenticatedUserProfile,
  getServerSqliteInfo,
  initializeServerSqlite,
  listServerBackups,
  readServerBackupFileForDownload,
  readServerDb,
  resolveStaffAccountRequestOnServer,
  restoreDatabaseFromZipBuffer,
  restoreServerBackupByName,
  restoreSqliteDatabaseFromBuffer,
  revokePersistedAuthSession,
  sanitizeDbForClient,
  setupInitialAdminOnServer,
  submitRegistrationRequestOnServer,
  submitResetRequestOnServer,
  validatePersistedAuthSession,
  verifyStaffCredentialsOnServer,
  writeServerDb,
} from './server/store.ts';

interface AuthedSocket extends WebSocket {
  session?: AuthSession;
  counterId?: string;
}

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const sqliteInfo = await initializeServerSqlite();
  console.log(
    `SQLite3 database ready at "${sqliteInfo.relativePath}" (${sqliteInfo.journalMode}, integrity=${sqliteInfo.integrityOk ? 'ok' : 'recovered'})`,
  );

  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const wsClients = new Set<AuthedSocket>();

  function broadcastPresence() {
    const activeCounters = wsClients.size;
    const msg = JSON.stringify({
      type: 'presence:update',
      connectedCounters: activeCounters,
    });
    for (const client of wsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
  }

  function broadcastDbSync(db: MtmsDatabase, updatedBy: string) {
    const msg = JSON.stringify({
      type: 'db:sync',
      serverRevision: db.serverRevision || 1,
      updatedBy,
      db: sanitizeDbForClient(db),
      connectedCounters: wsClients.size,
    });
    for (const client of wsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
  }

  server.on('upgrade', async (request, socket, head) => {
    try {
      const reqUrl = new URL(
        request.url || '/',
        `http://${request.headers.host || 'localhost'}`,
      );
      if (reqUrl.pathname !== '/ws') {
        return;
      }
      const token = reqUrl.searchParams.get('token') || '';
      const verified = verifyAuthToken(token);
      if (!verified) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      const sessionCheck = await validatePersistedAuthSession(token);
      if (!sessionCheck.valid) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        const authedWs = ws as AuthedSocket;
        authedWs.session = {
          userId: verified.userId,
          username: verified.username,
          fullName: verified.fullName,
          role: verified.role,
          loggedInAt: verified.loggedInAt,
        };
        wsClients.add(authedWs);
        broadcastPresence();

        authedWs.on('close', () => {
          wsClients.delete(authedWs);
          broadcastPresence();
        });
        authedWs.on('error', () => {
          wsClients.delete(authedWs);
          broadcastPresence();
        });
      });
    } catch {
      socket.destroy();
    }
  });

  async function requireAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) {
    try {
      const token = extractBearerToken(req);
      const verified = verifyAuthToken(token);
      if (!verified) {
        res.status(401).json({
          error: 'Sesi tidak sah atau telah tamat tempoh. Sila log masuk semula.',
        });
        return;
      }
      const sessionCheck = await validatePersistedAuthSession(token);
      if (!sessionCheck.valid) {
        res.status(401).json({
          error: 'Sesi telah ditamatkan atau tidak lagi aktif. Sila log masuk semula.',
        });
        return;
      }
      (req as express.Request & { authSession: AuthSession; authToken: string }).authSession = {
        userId: verified.userId,
        username: verified.username,
        fullName: verified.fullName,
        role: verified.role,
        loggedInAt: verified.loggedInAt,
      };
      (req as express.Request & { authToken: string }).authToken = token;
      next();
    } catch {
      res.status(401).json({
        error: 'Pengesahan sesi gagal. Sila log masuk semula.',
      });
    }
  }

  const publicAuthRateMap = new Map<string, number[]>();
  function checkPublicAuthRateLimit(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const recent = (publicAuthRateMap.get(ip) || []).filter(
      (ts) => now - ts < windowMs,
    );
    if (recent.length >= 30) {
      res.status(429).json({
        error:
          'Terlalu banyak percubaan daripada alamat ini. Sila cuba sebentar lagi.',
      });
      return;
    }
    recent.push(now);
    publicAuthRateMap.set(ip, recent);
    next();
  }

  app.get('/api/health', async (_req, res) => {
    const db = await readServerDb();
    res.json({
      ok: true,
      serverRevision: db.serverRevision || 1,
      connectedCounters: wsClients.size,
    });
  });

  app.get('/api/auth/status', async (_req, res) => {
    try {
      const db = await readServerDb();
      res.json({
        needsAdminSetup: isAdminSetupRequired(db.users),
        facilitySettings: db.facilitySettings,
        connectedCounters: wsClients.size,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memeriksa status pelayan.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    try {
      const user = await getAuthenticatedUserProfile(authSession.userId);
      res.json({
        session: authSession,
        user,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal membaca profil pengguna aktif.',
      });
    }
  });

  app.post('/api/auth/setup-admin', checkPublicAuthRateLimit, async (req, res) => {
    try {
      const { fullName, password, mmcOrRegistrationNo } = req.body as {
        fullName?: string;
        password?: string;
        mmcOrRegistrationNo?: string;
      };
      if (!password || password.trim().length < 6) {
        res.status(400).json({
          error:
            'Kata laluan pentadbir mestilah sekurang-kurangnya 6 aksara.',
        });
        return;
      }
      const { db, session } = await setupInitialAdminOnServer({
        fullName: fullName || 'Pentadbir Sistem MTMS',
        password,
        mmcOrRegistrationNo,
      });
      const token = signAuthToken(session);
      await createPersistedAuthSession(token, session);
      res.json({
        token,
        session,
        db: sanitizeDbForClient(db),
        serverRevision: db.serverRevision || 1,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal melengkapkan persediaan pentadbir awal.',
      });
    }
  });

  app.post('/api/auth/login', checkPublicAuthRateLimit, async (req, res) => {
    try {
      const { username, password } = req.body as {
        username?: string;
        password?: string;
      };
      if (!username || !password) {
        res
          .status(400)
          .json({ error: 'Nama pengguna dan kata laluan wajib diisi.' });
        return;
      }
      const { db, session } = await authenticateOnServer(username, password);
      const token = signAuthToken(session);
      await createPersistedAuthSession(token, session);
      res.json({
        token,
        session,
        db: sanitizeDbForClient(db),
        serverRevision: db.serverRevision || 1,
      });
    } catch (err) {
      res.status(401).json({
        error:
          err instanceof Error
            ? err.message
            : 'Nama pengguna atau kata laluan tidak sah.',
      });
    }
  });

  app.post('/api/auth/logout', requireAuth, async (req, res) => {
    const authReq = req as express.Request & {
      authSession: AuthSession;
      authToken?: string;
    };
    const authSession = authReq.authSession;
    try {
      if (authReq.authToken) {
        await revokePersistedAuthSession(authReq.authToken);
      }
      const db = await readServerDb();
      const updated = await writeServerDb({
        ...db,
        serverRevision: (db.serverRevision || 1) + 1,
        auditLogs: [
          {
            id: `aud_${Date.now().toString(36)}`,
            timestamp: new Date().toISOString(),
            userId: authSession.userId,
            userName: authSession.fullName,
            role: authSession.role,
            action: 'LOG_KELUAR',
            module: 'Auth' as const,
            details: `${authSession.fullName} telah log keluar daripada sistem.`,
          },
          ...db.auditLogs,
        ].slice(0, 2000),
      });
      broadcastDbSync(updated, authSession.fullName);
    } catch {
      // ignore logout audit failures
    }
    res.json({ ok: true });
  });

  app.post(
    '/api/auth/register-request',
    checkPublicAuthRateLimit,
    async (req, res) => {
      try {
        const { fullName, username, role, registrationNo, password } =
          req.body as {
            fullName?: string;
            username?: string;
            role?: ClinicalUserRole;
            registrationNo?: string;
            password?: string;
          };

        const { db, request } = await submitRegistrationRequestOnServer({
          fullName: fullName || '',
          username: username || '',
          role: role as ClinicalUserRole,
          registrationNo: registrationNo || '',
          password: password || '',
        });

        broadcastDbSync(db, request.fullName);

        res.status(201).json({
          ok: true,
          requestCode: request.requestCode,
          message: `Permohonan pendaftaran (${request.requestCode}) telah dihantar ke Administrator Task untuk kelulusan Admin klinik.`,
        });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Gagal menghantar permohonan pendaftaran pengguna baru.',
        });
      }
    },
  );

  app.post(
    '/api/auth/reset-request',
    checkPublicAuthRateLimit,
    async (req, res) => {
      try {
        const {
          requestType,
          role,
          identifier,
          registrationNo,
          proposedUsername,
          proposedPassword,
          reasonNotes,
        } = req.body as {
          requestType?: Exclude<AccountRequestType, 'registration'>;
          role?: ClinicalUserRole;
          identifier?: string;
          registrationNo?: string;
          proposedUsername?: string;
          proposedPassword?: string;
          reasonNotes?: string;
        };

        const { db, request } = await submitResetRequestOnServer({
          requestType: requestType || 'reset_password',
          role: role as ClinicalUserRole,
          identifier: identifier || '',
          registrationNo: registrationNo || '',
          proposedUsername,
          proposedPassword,
          reasonNotes,
        });

        broadcastDbSync(db, request.fullName);

        res.status(201).json({
          ok: true,
          requestCode: request.requestCode,
          message: `Permohonan tetap semula akses (${request.requestCode}) telah dihantar ke Administrator Task untuk kelulusan Admin klinik.`,
        });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Gagal menghantar permohonan tetap semula kata laluan / nama pengguna.',
        });
      }
    },
  );

  app.post(
    '/api/admin/account-requests/:id/resolve',
    requireAuth,
    async (req, res) => {
      const authSession = (
        req as express.Request & { authSession: AuthSession }
      ).authSession;
      if (authSession.role !== 'Admin') {
        res.status(403).json({
          error:
            'Hanya Pentadbir (Admin) dibenarkan meluluskan atau menolak permohonan akaun.',
        });
        return;
      }
      try {
        const requestId = req.params.id;
        const { decision, adminNote } = req.body as {
          decision?: 'approve' | 'reject';
          adminNote?: string;
        };
        if (decision !== 'approve' && decision !== 'reject') {
          res.status(400).json({ error: 'Keputusan tidak sah.' });
          return;
        }
        const { db, resolvedRequest } =
          await resolveStaffAccountRequestOnServer(
            requestId,
            decision,
            adminNote,
            authSession,
          );
        broadcastDbSync(db, authSession.fullName);
        res.json({
          ok: true,
          resolvedRequest: {
            ...resolvedRequest,
            pendingPasswordHash: undefined,
          },
          db: sanitizeDbForClient(db),
          serverRevision: db.serverRevision || 1,
        });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Gagal memproses keputusan Administrator Task.',
        });
      }
    },
  );

  app.post(
    '/api/auth/verify-staff',
    requireAuth,
    checkPublicAuthRateLimit,
    async (req, res) => {
    try {
      const { userIdOrUsername, password, requiredRoles } = req.body as {
        userIdOrUsername?: string;
        password?: string;
        requiredRoles?: UserRole[];
      };
      if (!userIdOrUsername || !password) {
        res
          .status(400)
          .json({ error: 'Identiti staf dan kata laluan wajib diisi.' });
        return;
      }
      const staff = await verifyStaffCredentialsOnServer(
        userIdOrUsername,
        password,
      );
      if (!isRoleAllowedForStaffVerify(staff.role, requiredRoles)) {
        res.status(403).json({
          error: `Peranan ${staff.role} tidak dibenarkan untuk pengesahan tindakan ini.`,
        });
        return;
      }
      res.json({ verified: true, staff });
    } catch (err) {
      res.status(401).json({
        error:
          err instanceof Error
            ? err.message
            : 'Pengesahan kelayakan staf gagal.',
      });
    }
  });

  app.get('/api/db', requireAuth, async (_req, res) => {
    try {
      const db = await readServerDb();
      res.json({
        db: sanitizeDbForClient(db),
        serverRevision: db.serverRevision || 1,
        connectedCounters: wsClients.size,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal membaca pangkalan data pelayan.',
      });
    }
  });

  app.put('/api/db', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    try {
      const { db: incomingDb, expectedRevision } = req.body as {
        db?: MtmsDatabase;
        expectedRevision?: number;
      };
      if (!incomingDb || !Array.isArray(incomingDb.patients)) {
        res.status(400).json({ error: 'Struktur pangkalan data tidak sah.' });
        return;
      }

      const { db: saved } = await commitClientDatabaseUpdate(
        incomingDb,
        authSession,
        expectedRevision,
      );

      broadcastDbSync(saved, authSession.fullName);

      res.json({
        db: sanitizeDbForClient(saved),
        serverRevision: saved.serverRevision || 1,
        connectedCounters: wsClients.size,
      });
    } catch (err) {
      const conflictErr = err as Error & {
        statusCode?: number;
        latestDb?: MtmsDatabase;
      };
      if (conflictErr.statusCode === 409 && conflictErr.latestDb) {
        res.status(409).json({
          error: conflictErr.message,
          db: sanitizeDbForClient(conflictErr.latestDb),
          serverRevision: conflictErr.latestDb.serverRevision || 1,
        });
        return;
      }
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan perubahan ke pelayan.',
      });
    }
  });

  app.get('/api/db/backups', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    if (authSession.role !== 'Admin') {
      res.status(403).json({ error: 'Hanya Admin boleh melihat sandaran pelayan.' });
      return;
    }
    try {
      const backups = await listServerBackups();
      res.json({ backups });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : 'Gagal menyenaraikan sandaran.',
      });
    }
  });

  app.post('/api/db/backup-snapshot', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    if (authSession.role !== 'Admin') {
      res.status(403).json({ error: 'Hanya Admin boleh mencipta snapshot.' });
      return;
    }
    try {
      const { backup, db } = await createManualServerBackup(authSession);
      broadcastDbSync(db, authSession.fullName);
      res.json({
        backup,
        serverRevision: db.serverRevision || 1,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : 'Gagal mencipta snapshot pelayan.',
      });
    }
  });

  app.post('/api/db/restore-backup', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    if (authSession.role !== 'Admin') {
      res.status(403).json({ error: 'Hanya Admin boleh memulihkan sandaran.' });
      return;
    }
    try {
      const { filename } = req.body as { filename?: string };
      if (!filename) {
        res.status(400).json({ error: 'Nama fail sandaran diperlukan.' });
        return;
      }
      const restored = await restoreServerBackupByName(filename, authSession);
      broadcastDbSync(restored, authSession.fullName);
      res.json({
        db: sanitizeDbForClient(restored),
        serverRevision: restored.serverRevision || 1,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memulihkan snapshot sandaran.',
      });
    }
  });

  app.get('/api/db/sqlite-info', requireAuth, async (_req, res) => {
    try {
      const info = await getServerSqliteInfo();
      res.json({ info });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal membaca maklumat pangkalan data SQLite3.',
      });
    }
  });

  app.get('/api/db/export-sqlite', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    if (authSession.role !== 'Admin') {
      res.status(403).json({
        error: 'Hanya Admin boleh memuat turun fail pangkalan data SQLite3.',
      });
      return;
    }
    try {
      const { buffer, filename, sha256, db } =
        await exportSqliteDatabaseBuffer(authSession);
      broadcastDbSync(db, authSession.fullName);
      res.setHeader('Content-Type', 'application/x-sqlite3');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`,
      );
      res.setHeader('X-Snapshot-Filename', filename);
      res.setHeader('X-Snapshot-SHA256', sha256);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengeksport pangkalan data SQLite3.',
      });
    }
  });

  app.get('/api/db/export-zip', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    if (authSession.role !== 'Admin') {
      res.status(403).json({
        error:
          'Hanya Admin dibenarkan mengeksport arkib sandaran ZIP pangkalan data.',
      });
      return;
    }
    try {
      const { buffer, filename, sha256, db, stats } =
        await exportSqliteZipBuffer(authSession);
      broadcastDbSync(db, authSession.fullName);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`,
      );
      res.setHeader('X-Snapshot-Filename', filename);
      res.setHeader('X-Snapshot-SHA256', sha256);
      res.setHeader('X-Snapshot-Patients', String(stats.patientsCount));
      res.setHeader('X-Snapshot-Dispensing', String(stats.dispensingCount));
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengeksport arkib sandaran ZIP.',
      });
    }
  });

  app.get(
    '/api/db/backups/:filename/download',
    requireAuth,
    async (req, res) => {
      const authSession = (
        req as express.Request & { authSession: AuthSession }
      ).authSession;
      if (authSession.role !== 'Admin') {
        res.status(403).json({
          error: 'Hanya Admin boleh memuat turun fail snapshot pelayan.',
        });
        return;
      }
      try {
        const file = await readServerBackupFileForDownload(req.params.filename);
        res.setHeader('Content-Type', file.contentType);
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${file.filename}"`,
        );
        res.setHeader('X-Snapshot-Filename', file.filename);
        res.setHeader('X-Snapshot-SHA256', file.sha256);
        res.setHeader('Cache-Control', 'no-store');
        res.send(file.buffer);
      } catch (err) {
        res.status(404).json({
          error:
            err instanceof Error
              ? err.message
              : 'Fail snapshot sandaran tidak ditemui.',
        });
      }
    },
  );

  app.post('/api/db/restore-sqlite', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    if (authSession.role !== 'Admin') {
      res.status(403).json({
        error: 'Hanya Admin boleh memulihkan fail pangkalan data SQLite3.',
      });
      return;
    }
    try {
      const { filename, base64Data } = req.body as {
        filename?: string;
        base64Data?: string;
      };
      if (!base64Data || typeof base64Data !== 'string') {
        res.status(400).json({
          error: 'Data fail SQLite3 (.db / .zip) tidak lengkap.',
        });
        return;
      }
      const buf = Buffer.from(base64Data, 'base64');
      const isZip =
        (filename && filename.toLowerCase().endsWith('.zip')) ||
        (buf.length >= 4 &&
          buf[0] === 0x50 &&
          buf[1] === 0x4b &&
          buf[2] === 0x03 &&
          buf[3] === 0x04);

      const restored = isZip
        ? await restoreDatabaseFromZipBuffer(
            buf,
            authSession,
            filename || 'mtms-backup.zip',
          )
        : await restoreSqliteDatabaseFromBuffer(
            buf,
            authSession,
            filename || 'mtms-clinic.db',
          );

      broadcastDbSync(restored, authSession.fullName);
      res.json({
        ok: true,
        db: sanitizeDbForClient(restored),
        serverRevision: restored.serverRevision || 1,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memulihkan pangkalan data daripada fail SQLite3.',
      });
    }
  });

  app.post('/api/db/restore-zip', requireAuth, async (req, res) => {
    const authSession = (
      req as express.Request & { authSession: AuthSession }
    ).authSession;
    if (authSession.role !== 'Admin') {
      res.status(403).json({
        error: 'Hanya Admin dibenarkan memulihkan pangkalan data daripada fail ZIP.',
      });
      return;
    }
    try {
      const { filename, base64Data } = req.body as {
        filename?: string;
        base64Data?: string;
      };
      if (!base64Data || typeof base64Data !== 'string') {
        res.status(400).json({
          error: 'Data fail arkib ZIP tidak lengkap.',
        });
        return;
      }
      const buf = Buffer.from(base64Data, 'base64');
      const restored = await restoreDatabaseFromZipBuffer(
        buf,
        authSession,
        filename || 'mtms-database-backup.zip',
      );
      broadcastDbSync(restored, authSession.fullName);
      res.json({
        ok: true,
        db: sanitizeDbForClient(restored),
        serverRevision: restored.serverRevision || 1,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memulihkan pangkalan data daripada fail arkib ZIP.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `MTMS Centralized Clinic Server listening on http://0.0.0.0:${PORT}`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start MTMS server:', err);
  process.exit(1);
});
