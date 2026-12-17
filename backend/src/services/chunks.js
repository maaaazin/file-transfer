const fs = require('node:fs/promises');
const { createWriteStream } = require('node:fs');
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const storageRoot = process.env.STORAGE_ROOT || path.resolve('storage');

async function stageChunk(request, maxSize) {
  const directory = path.join(storageRoot, 'staging');
  await fs.mkdir(directory, { recursive: true });
  const stagedPath = path.join(directory, randomUUID());
  const hash = createHash('sha256');
  let size = 0;
  const counter = new Transform({
    transform(chunk, encoding, callback) {
      size += chunk.length;
      if (size <= maxSize) {
        hash.update(chunk);
        callback(null, chunk);
      } else {
        callback();
      }
    }
  });
  try {
    await pipeline(request, counter, createWriteStream(stagedPath, { flags: 'wx' }));
    return { stagedPath, size, sha256: hash.digest('hex') };
  } catch (error) {
    await fs.rm(stagedPath, { force: true });
    throw error;
  }
}

function chunkPath(transferId, chunkId) {
  return path.join(storageRoot, 'chunks', transferId, chunkId);
}

function ranges(indices) {
  const result = [];
  for (const index of indices) {
    const last = result[result.length - 1];
    if (last && last.end + 1 === index) last.end = index;
    else result.push({ start: index, end: index });
  }
  return result.map(({ start, end }) => start === end ? String(start) : `${start}-${end}`).join(',');
}

module.exports = { stageChunk, chunkPath, ranges };
