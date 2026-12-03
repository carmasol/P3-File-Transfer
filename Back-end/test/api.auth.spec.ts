import { PasswordHasher } from '@nestjs/authentication';

import {
    createTestApp,
    type TestContext,
} from './helpers/testing-module';
import { userRow } from './factories/user.factory';

const PASSWORD = 'mot-de-passe-solide';

describe('API — authentification (e2e)', () => {
    let ctx: TestContext;
    let hasher: PasswordHasher;

    beforeAll(async () => {
        ctx = await createTestApp();
        hasher = new PasswordHasher({ logN: 10 });
    });

    afterAll(async () => {
        await ctx.app.close();
    });

    it('inscrit un utilisateur et renvoie un jeton', async () => {
        ctx.prisma.user.findUnique.mockResolvedValue(null);
        ctx.prisma.user.create.mockResolvedValue(userRow() as never);

        const response = await ctx
            .http()
            .post('/auth/register')
            .send({ email: '  Alice@Example.com ', password: PASSWORD })
            .expect(201);

        expect(response.body.token).toEqual(expect.any(String));
        expect(response.body.user).toEqual({
            id: userRow().id,
            email: 'alice@example.com',
        });
    });

    it('refuse un email déjà utilisé (409)', async () => {
        ctx.prisma.user.findUnique.mockResolvedValue({
            id: userRow().id,
        } as never);

        await ctx
            .http()
            .post('/auth/register')
            .send({ email: 'alice@example.com', password: PASSWORD })
            .expect(409);
    });

    it('rejette un corps invalide avec le pipe Zod global (400)', async () => {
        await ctx
            .http()
            .post('/auth/register')
            .send({ email: 'pas-un-email', password: 'court' })
            .expect(400);

        expect(ctx.prisma.user.create).not.toHaveBeenCalled();
    });

    it('refuse des identifiants erronés (401)', async () => {
        ctx.prisma.user.findUnique.mockResolvedValue(
            userRow({ passwordHash: await hasher.hash('un-autre-mot-de-passe') }),
        );

        await ctx
            .http()
            .post('/auth/login')
            .send({ email: 'alice@example.com', password: PASSWORD })
            .expect(401);
    });

    it('refuse un compte inconnu (401)', async () => {
        ctx.prisma.user.findUnique.mockResolvedValue(null);

        await ctx
            .http()
            .post('/auth/login')
            .send({ email: 'inconnu@example.com', password: PASSWORD })
            .expect(401);
    });

    it('connecte un utilisateur valide (200)', async () => {
        ctx.prisma.user.findUnique.mockResolvedValue(
            userRow({ passwordHash: await hasher.hash(PASSWORD) }),
        );

        const response = await ctx
            .http()
            .post('/auth/login')
            .send({ email: 'alice@example.com', password: PASSWORD })
            .expect(200);

        expect(response.body.token).toEqual(expect.any(String));
        expect(response.body.user.id).toBe(userRow().id);
    });

    it('protège /auth/me sans jeton (401) et le sert avec (200)', async () => {
        await ctx.http().get('/auth/me').expect(401);

        ctx.prisma.user.findUnique.mockResolvedValue(null);
        ctx.prisma.user.create.mockResolvedValue(userRow() as never);
        const login = await ctx
            .http()
            .post('/auth/register')
            .send({ email: 'alice@example.com', password: PASSWORD })
            .expect(201);

        ctx.prisma.user.findUnique.mockResolvedValue({
            id: userRow().id,
            email: userRow().email,
        } as never);

        const me = await ctx
            .http()
            .get('/auth/me')
            .set('Authorization', `Bearer ${login.body.token}`)
            .expect(200);

        expect(me.body).toEqual({
            id: userRow().id,
            email: userRow().email,
        });
    });

    it('sert la racine publique', async () => {
        await ctx.http().get('/').expect(200).expect('Hello World!');
    });
});
