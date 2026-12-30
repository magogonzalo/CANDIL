import fs from 'node:fs';
import * as R from 'resedit';
const exe = R.NtExecutable.from(fs.readFileSync('dist/Candil.exe'));
const res = R.NtExecutableResource.from(exe);
const ico = R.Data.IconFile.from(fs.readFileSync('build/icon.ico'));
R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map(i => i.data));
res.outputResource(exe);
fs.writeFileSync('dist/Candil.exe', Buffer.from(exe.generate()));
