import { exportJWK, generateKeyPair, type JWK } from 'jose';

type GeneratedPair = Awaited<ReturnType<typeof generateKeyPair>>;

export type KeyMaterial = {
  kid: string;
  alg: 'ES256';
  publicKey: GeneratedPair['publicKey'];
  privateKey: GeneratedPair['privateKey'];
  jwks: { keys: JWK[] };
};

const DEMO_KID = 'demo-es256-1';

export async function createKeyMaterial(): Promise<KeyMaterial> {
  const { publicKey, privateKey } = await generateKeyPair('ES256', { extractable: true });
  const jwk = await exportJWK(publicKey);
  jwk.kid = DEMO_KID;
  jwk.use = 'sig';
  jwk.alg = 'ES256';

  return {
    kid: DEMO_KID,
    alg: 'ES256',
    publicKey,
    privateKey,
    jwks: { keys: [jwk] },
  };
}
