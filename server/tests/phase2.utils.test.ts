import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { EmployeeRole } from '@bloodbank/shared';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { validateRequest } from '../src/middleware/validateRequest.js';
import { generateBagCode } from '../src/utils/barcode.js';
import { UnauthorizedError } from '../src/utils/errors.js';
import { parseDurationToMs, signAuthToken, verifyAuthToken } from '../src/utils/jwt.js';
import { hashPassword, verifyPassword } from '../src/utils/password.js';

describe('Phase 2.1 Security Utilities & Middleware', () => {
  describe('password utility', () => {
    it('hashes and verifies passwords while preserving whitespace', async () => {
      const hash = await hashPassword('  SecretPass 123  ');
      expect(hash).not.toBe('  SecretPass 123  ');
      expect(await verifyPassword('  SecretPass 123  ', hash)).toBe(true);
      expect(await verifyPassword('SecretPass 123', hash)).toBe(false);
    });
  });

  describe('jwt utility', () => {
    const secret = 'unit-test-secret-with-at-least-32-bytes-length';

    it('signs and verifies valid JWT tokens', () => {
      const token = signAuthToken(
        { sub: 'emp-1', username: 'nurse1', role: EmployeeRole.COLLECTION_NURSE },
        { secret, expiresIn: '1h' },
      );
      const decoded = verifyAuthToken(token, secret);
      expect(decoded).toEqual({
        sub: 'emp-1',
        username: 'nurse1',
        role: EmployeeRole.COLLECTION_NURSE,
      });
    });

    it('rejects tampered or expired tokens with UnauthorizedError', () => {
      const token = signAuthToken(
        { sub: 'emp-1', username: 'nurse1', role: EmployeeRole.COLLECTION_NURSE },
        { secret, expiresIn: -10 },
      );
      expect(() => verifyAuthToken(token, secret)).toThrow(UnauthorizedError);
      expect(() => verifyAuthToken('bad.token.value', secret)).toThrow(UnauthorizedError);
    });

    it('parses duration strings to milliseconds', () => {
      expect(parseDurationToMs('8h')).toBe(8 * 60 * 60 * 1000);
      expect(parseDurationToMs('15m')).toBe(15 * 60 * 1000);
      expect(parseDurationToMs('60')).toBe(60 * 1000);
    });
  });

  describe('barcode generator', () => {
    it('generates BB-YYYYMMDD-XXXXXX format and produces unique codes', () => {
      const fixedDate = new Date('2026-12-04T10:00:00Z');
      const codes = new Set<string>();
      for (let i = 0; i < 200; i += 1) {
        const code = generateBagCode(fixedDate);
        expect(code).toMatch(/^BB-20261204-[A-HJ-NP-Z2-9]{6}$/);
        codes.add(code);
      }
      expect(codes.size).toBe(200);
    });
  });

  describe('validateRequest & errorHandler middleware', () => {
    const app = express();
    app.use(express.json());

    app.post(
      '/items/:id',
      validateRequest({
        params: z.object({ id: z.string().uuid() }),
        query: z.object({ limit: z.coerce.number().int().min(1).max(10) }),
        body: z.object({ name: z.string().trim().min(2) }),
      }),
      (req, res) => {
        res.status(200).json({ params: req.params, query: req.query, body: req.body });
      },
    );

    app.get('/boom', () => {
      throw new Error('Sensitive DB password leak');
    });

    app.use(errorHandler);

    it('returns 400 with structured validation issues for invalid params/query/body', async () => {
      const res = await request(app)
        .post('/items/not-a-uuid?limit=99')
        .send({ name: 'a' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'params.id' }),
          expect.objectContaining({ field: 'query.limit' }),
          expect.objectContaining({ field: 'body.name' }),
        ]),
      );
    });

    it('passes parsed and trimmed input through on valid request', async () => {
      const validId = '550e8400-e29b-41d4-a716-446655440000';
      const res = await request(app)
        .post(`/items/${validId}?limit=5`)
        .send({ name: '  Whole Blood  ' });

      expect(res.status).toBe(200);
      expect(res.body.body).toEqual({ name: 'Whole Blood' });
      expect(res.body.query).toEqual({ limit: 5 });
    });

    it('masks unexpected errors in 500 response without leaking internals', async () => {
      const res = await request(app).get('/boom');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Internal server error',
        },
      });
    });
  });
});
