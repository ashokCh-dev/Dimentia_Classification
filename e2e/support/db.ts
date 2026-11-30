import { Pool } from 'pg';
import { DATABASE_URL } from './env';

/** Thin read-only helper used to verify that UI actions really changed the database. */
export class Db {
  private pool = new Pool({ connectionString: DATABASE_URL, max: 2 });

  async one<T = any>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    const res = await this.pool.query(sql, params);
    return res.rows[0];
  }

  async all<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.pool.query(sql, params)).rows;
  }

  userByUsername(username: string) {
    return this.one('SELECT * FROM users WHERE username = $1', [username]);
  }

  async countUsers(where: { username?: string; email?: string }) {
    const row = await this.one<{ n: string }>(
      'SELECT count(*) AS n FROM users WHERE username = $1 OR email = $2',
      [where.username ?? null, where.email ?? null],
    );
    return Number(row!.n);
  }

  patientsOfDoctor(doctorId: number) {
    return this.all('SELECT * FROM patients WHERE doctor_id = $1 ORDER BY id', [doctorId]);
  }

  patientByCode(patientId: string) {
    return this.one('SELECT * FROM patients WHERE patient_id = $1', [patientId]);
  }

  analysesOfPatient(patientPk: number) {
    return this.all('SELECT * FROM nlp_analyses WHERE patient_id = $1 ORDER BY id', [patientPk]);
  }

  async countAnalyses() {
    return Number((await this.one<{ n: string }>('SELECT count(*) AS n FROM nlp_analyses'))!.n);
  }

  async countPatients() {
    return Number((await this.one<{ n: string }>('SELECT count(*) AS n FROM patients'))!.n);
  }

  close() {
    return this.pool.end();
  }
}
