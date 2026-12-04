using System;
using System.IO;
using System.IO.Compression;
using FlappySeal;

namespace Harness
{
    /// <summary>Writes a PixelCanvas as a PNG, optionally enlarged with hard pixel edges.</summary>
    static class Png
    {
        public static void Save(PixelCanvas c, string path, int scale = 1)
        {
            int w = c.W * scale, h = c.H * scale;
            var raw = new byte[(w * 4 + 1) * h];
            for (int y = 0; y < h; y++)
            {
                int row = y * (w * 4 + 1);
                raw[row] = 0;
                for (int x = 0; x < w; x++)
                    Buffer.BlockCopy(c.Rgba, ((y / scale) * c.W + x / scale) * 4, raw, row + 1 + x * 4, 4);
            }
            using (var fs = File.Create(path))
            {
                fs.Write(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, 0, 8);
                var ihdr = new byte[13];
                WriteBE(ihdr, 0, (uint)w); WriteBE(ihdr, 4, (uint)h);
                ihdr[8] = 8; ihdr[9] = 6;
                Chunk(fs, "IHDR", ihdr);
                using (var ms = new MemoryStream())
                {
                    using (var z = new ZLibStream(ms, CompressionLevel.Optimal, true)) z.Write(raw, 0, raw.Length);
                    Chunk(fs, "IDAT", ms.ToArray());
                }
                Chunk(fs, "IEND", new byte[0]);
            }
        }

        static void WriteBE(byte[] b, int o, uint v)
        {
            b[o] = (byte)(v >> 24); b[o + 1] = (byte)(v >> 16); b[o + 2] = (byte)(v >> 8); b[o + 3] = (byte)v;
        }

        static readonly uint[] Table = MakeTable();
        static uint[] MakeTable()
        {
            var t = new uint[256];
            for (uint n = 0; n < 256; n++)
            {
                uint c = n;
                for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xedb88320u ^ (c >> 1) : c >> 1;
                t[n] = c;
            }
            return t;
        }

        static void Chunk(Stream s, string type, byte[] data)
        {
            var len = new byte[4]; WriteBE(len, 0, (uint)data.Length); s.Write(len, 0, 4);
            var head = System.Text.Encoding.ASCII.GetBytes(type);
            s.Write(head, 0, 4); s.Write(data, 0, data.Length);
            uint crc = 0xffffffffu;
            foreach (byte b in head) crc = Table[(crc ^ b) & 255] ^ (crc >> 8);
            foreach (byte b in data) crc = Table[(crc ^ b) & 255] ^ (crc >> 8);
            var c = new byte[4]; WriteBE(c, 0, crc ^ 0xffffffffu); s.Write(c, 0, 4);
        }
    }
}
