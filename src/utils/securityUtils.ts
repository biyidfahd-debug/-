/**
 * Security and Biometrics Utilities for App Lock
 */

// Simple robust hash function for PIN (stored locally in client)
export async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`morocco_budget_salt_${pin}_secure`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(enteredPin: string, storedHash: string): Promise<boolean> {
  const enteredHash = await hashPin(enteredPin);
  return enteredHash === storedHash;
}

// Check if device supports WebAuthn / Biometrics (Touch ID, Face ID, Android Fingerprint, Windows Hello)
export async function isBiometricsAvailable(): Promise<boolean> {
  if (
    typeof window !== 'undefined' &&
    window.PublicKeyCredential &&
    typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
  ) {
    try {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      return false;
    }
  }
  return false;
}

// Request Biometric verification
export async function authenticateWithBiometrics(): Promise<boolean> {
  if (!window.PublicKeyCredential) {
    return false;
  }

  try {
    // Generate a random challenge
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    // Prompt user verifying platform authenticator (TouchID / FaceID / Fingerprint)
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'ميزانيتي - My Budget' },
        user: {
          id: new Uint8Array([1, 2, 3, 4]),
          name: 'user@budget.local',
          displayName: 'Budget User',
        },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    });

    return !!credential;
  } catch (error: any) {
    // User cancelled or not supported
    console.warn('Biometric auth prompt result:', error?.name || error);
    // If user cancelled, return false
    return false;
  }
}
