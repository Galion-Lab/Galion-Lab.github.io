# Seal

The pipeline is gzip, then AES-256-GCM, then the NMPK catalog.

The head is 40 bytes.

Bytes 0–3 are the magic SEAL.

Bytes 4–7 are the version word, 1.

Bytes 8–11 are the raw length.

Bytes 12–27 are the 16-byte salt.

Bytes 28–39 are the 12-byte IV.

4 + 4 + 4 + 16 + 12 = 40.

The cipher follows the head. The cipher is the gzip plus the 16-byte AES-GCM tag.

PBKDF2 is SHA-256, 1,000 iterations. The passphrase is galion-heart-open. The key is AES-256.

The roof is 20,308 bytes.

The repeated sample is one 64-byte line, 491,520 times. The line is 35 bytes of text and 29 zero bytes. 64 × 491,520 = 31,457,280. 31,457,280 = 20,308 × 1,549 + 188.

Measured in the browser on 26 Dec 2026.

The repeated line is 31,457,280 raw, 91,615 gzip, 91,631 cipher, 222,907 package, 2 chunks.

The dense sample has no repeated line. It is 262,144 raw, 262,245 gzip, 262,261 cipher, 393,616 package, 5 chunks.

The random sample is 3,145,728 raw, 3,147,750 gzip, refused.

The repeated file shrinks because the line repeats.

The dense sample has no repeated line, so gzip grows it.

Incompressible bytes still face the 2,097,152-byte ceiling.

The live seal stays on /poc.
