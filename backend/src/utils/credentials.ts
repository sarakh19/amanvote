import { randomInt } from 'node:crypto';
import {
  CREDENTIAL_ALPHABET,
  VOTER_PASSWORD_LENGTH,
  VOTER_USERNAME_RANDOM_LENGTH,
} from '../config/security.js';

function randomString(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++)
    out += CREDENTIAL_ALPHABET[randomInt(CREDENTIAL_ALPHABET.length)];
  return out;
}

/** Cryptographically random voter password. Shown only in the SMS; never stored or logged. */
export function generateVoterPassword(): string {
  return randomString(VOTER_PASSWORD_LENGTH);
}

/** Random, lowercase, globally unique candidate username (uniqueness enforced by the DB). */
export function generateVoterUsername(): string {
  return `v${randomString(VOTER_USERNAME_RANDOM_LENGTH)}`;
}
