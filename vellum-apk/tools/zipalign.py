#!/usr/bin/env python3
"""zipalign mínimo (sem binário nativo): alinha entradas STORED a 4 bytes.

Uso: zipalign.py entrada.apk saida.apk [alinhamento]
Mantém resources.arsc como STORED (exigência do Android 11+).
"""
import struct
import sys
import zipfile
import zlib

DOS_DATE = (0 << 9) | (1 << 5) | 1


def deflate(data):
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return c.compress(data) + c.flush()


def align(src, dst, alignment=4):
    zin = zipfile.ZipFile(src)
    central = []
    offset = 0
    with open(dst, 'wb') as out:
        for info in zin.infolist():
            data = zin.read(info.filename)
            name = info.filename.encode('utf-8')
            method = info.compress_type
            if info.filename == 'resources.arsc':
                method = zipfile.ZIP_STORED
            comp = data if method == zipfile.ZIP_STORED else deflate(data)
            crc = zlib.crc32(data) & 0xffffffff
            extra = b''
            if method == zipfile.ZIP_STORED:
                base = offset + 30 + len(name)
                pad = (alignment - (base % alignment)) % alignment
                if pad:
                    extra = struct.pack('<HH', 0, pad) + b'\x00' * pad
            local = struct.pack('<IHHHHHIIIHH', 0x04034b50, 20, 0, method, 0, DOS_DATE,
                                crc, len(comp), len(data), len(name), len(extra))
            out.write(local + name + extra + comp)
            central.append(struct.pack('<IHHHHHHIIIHHHHHII', 0x02014b50, 20, 20, 0, method,
                                       0, DOS_DATE, crc, len(comp), len(data), len(name), 0, 0,
                                       0, 0, (info.external_attr >> 16) & 0xFFFF, offset) + name)
            offset += len(local) + len(name) + len(extra) + len(comp)
        cd_start = offset
        for e in central:
            out.write(e)
        cd_size = sum(len(e) for e in central)
        out.write(struct.pack('<IHHHHIIH', 0x06054b50, 0, 0, len(central), len(central),
                              cd_size, cd_start, 0))


if __name__ == '__main__':
    a = 4
    if len(sys.argv) > 3:
        a = int(sys.argv[3])
    align(sys.argv[1], sys.argv[2], a)
    print('aligned', sys.argv[2])
