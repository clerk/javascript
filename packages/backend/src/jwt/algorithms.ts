type SignatureAlgorithm = {
  importParams: RsaHashedImportParams | EcKeyImportParams;
  signatureParams: Algorithm | EcdsaParams;
  kty: string;
  crv?: string;
};

const RSA_ALGORITHM_NAME = 'RSASSA-PKCS1-v1_5';

function rsa(hash: string): SignatureAlgorithm {
  return {
    importParams: { name: RSA_ALGORITHM_NAME, hash: { name: hash } },
    signatureParams: { name: RSA_ALGORITHM_NAME },
    kty: 'RSA',
  };
}

const signatureAlgorithms: Record<string, SignatureAlgorithm> = {
  RS256: rsa('SHA-256'),
  RS384: rsa('SHA-384'),
  RS512: rsa('SHA-512'),
  ES256: {
    importParams: { name: 'ECDSA', namedCurve: 'P-256' },
    signatureParams: { name: 'ECDSA', hash: 'SHA-256' },
    kty: 'EC',
    crv: 'P-256',
  },
};

export const algs = Object.keys(signatureAlgorithms);

export function getSignatureAlgorithm(algorithmName: string): SignatureAlgorithm {
  if (!algs.includes(algorithmName)) {
    throw new Error(`Unsupported algorithm ${algorithmName}, expected one of ${algs.join(',')}.`);
  }
  return signatureAlgorithms[algorithmName];
}

export function isKeyCompatibleWithAlgorithm(key: JsonWebKey, algorithmName: string): boolean {
  if (!algs.includes(algorithmName)) {
    return false;
  }
  const { kty, crv } = signatureAlgorithms[algorithmName];
  return (
    key.kty === kty && (crv === undefined || key.crv === crv) && (key.alg === undefined || key.alg === algorithmName)
  );
}
