# Open research for all humanity

A full open research project, to benefit all humanity, so we can build and explore the universe.

The running name is NMP3. It is a research record, not a claim that a small file contains a file it was never given.

One cell is the chain u = −1, 0, 1. The step is +1. The pitch 23 is the drawing gap.

Field is the block. The slice is u = 0. The sheet is the three layers.

The field frame is computed: 16 bytes plus 32 bytes a cell. It is not a stored file.

The ladder is 44 bytes plus 32 bytes a record. 1184 records are 37932 bytes. It is an address, not a stored file.

A file is stored only when the gzip fits in 2,097,152 bytes. One missing chunk can be rebuilt. A third cannot.

The witness measurement is 397,333 bytes accepted and 397,334 rejected, Bitcoin Core 31.0.0 regtest, not broadcast.

The license is MIT, copyright 2026 Galion Labs.

The git repository is private. The Open page of the running site lists the files that ship with the app.

The landing page draws the cell, the slice of 169 cells, the sheet of 507 cells, the three sectors, the 32 chunks of 65,536 bytes, and the witness room of 397,333 bytes at weight 400,000.

PAR1 is the XOR of the chunk bytes. PAR2 weights each chunk in GF(2^8). One missing chunk rebuilds from PAR1. Two missing chunks rebuild from PAR1 and PAR2.

The package file is an 84-byte header, an 8-byte record for each chunk, the gzip body, then PAR1 and PAR2. A package of 2,097,152 bytes takes 6 witness transactions of 397,333 bytes.

The header fields sum to 84. Each stored byte is mixed with a 169-byte sector pad. PAR2 uses GF(2^8) with polynomial 0x11d.

A package of 2,097,152 bytes splits into 5 payloads of 397,333 bytes and a last payload of 110,487 bytes.
