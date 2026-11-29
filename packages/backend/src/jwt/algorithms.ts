type SignatureAlgorithm = {
  importParams: RsaHashedImportParams | EcKeyImportParams;
  signatureParams: Algorithm | EcdsaParams;
  keyType: { kty: string; crv?: string };
};

const RSA_ALGORITHM_NAME = 'RSASSA-PKCS1-v1_5';

function rsa(hash: string): SignatureAlgorithm {
  return {
    importParams: { name: RSA_ALGORITHM_NAME, hash: { name: hash } },
    signatureParams: { name: RSA_ALGORITHM_NAME },
    keyType: { kty: 'RSA' },
  };
}

const signatureAlgorithms: Record<string, SignatureAlgorithm> = {
  RS256: rsa('SHA-256'),
  RS384: rsa('SHA-384'),
  RS512: rsa('SHA-512'),
  ES256: {
    importParams: { name: 'ECDSA', namedCurve: 'P-256' },
    signatureParams: { name: 'ECDSA', hash: 'SHA-256' },
    keyType: { kty: 'EC', crv: 'P-256' },
  },
};

export const algs = Object.keys(signatureAlgorithms);

function findSignatureAlgorithm(algorithmName: string): SignatureAlgorithm | undefined {
  return algs.includes(algorithmName) ? signatureAlgorithms[algorithmName] : undefined;
}

function getSignatureAlgorithmEntry(algorithmName: string): SignatureAlgorithm {
  const algorithm = findSignatureAlgorithm(algorithmName);
  if (!algorithm) {
    throw new Error(`Unsupported algorithm ${algorithmName}, expected one of ${algs.join(',')}.`);
  }
  return algorithm;
}

export function getCryptoAlgorithm(algorithmName: string): RsaHashedImportParams | EcKeyImportParams {
  return getSignatureAlgorithmEntry(algorithmName).importParams;
}

export function getSignatureAlgorithm(algorithmName: string): Algorithm | EcdsaParams {
  return getSignatureAlgorithmEntry(algorithmName).signatureParams;
}

export function isKeyCompatibleWithAlgorithm(key: JsonWebKey, algorithmName: string): boolean {
  const algorithm = findSignatureAlgorithm(algorithmName);
  if (!algorithm) {
    return false;
  }
  const { kty, crv } = algorithm.keyType;
  return (
    key.kty === kty && (crv === undefined || key.crv === crv) && (key.alg === undefined || key.alg === algorithmName)
  );
}
