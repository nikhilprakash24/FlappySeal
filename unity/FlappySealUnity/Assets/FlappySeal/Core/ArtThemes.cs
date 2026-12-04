using System;
using System.Collections.Generic;

namespace FlappySeal
{
    public static partial class Art
    {
        static void Bands(PixelCanvas c, int W, int floor, int[] water)
        {
            for (int i = 0; i < water.Length; i++)
                R(c, water[i], 0, Rd((double)(i * floor) / water.Length), W, (int)Math.Ceiling((double)floor / water.Length) + 1);
        }

        static void Ridge(PixelCanvas c, int W, int floor, int color, int baseH, int amp, int seed, int step, double offset)
        {
            int start = (int)Math.Floor(offset);
            for (int x = 0; x < W; x++)
            {
                int h = baseH + (int)(Hash(seed + FloorDiv(x + start, step)) % (uint)amp);
                R(c, color, x, floor - h, 1, h);
            }
        }

        static void ReefBackground(PixelCanvas c, int W, int H, double scroll, double t)
        {
            int floor = H - FloorH;
            Bands(c, W, floor, new[] { 0x2a86b8, 0x2277ab, 0x1b689c, 0x15598c, 0x104a7a, 0x0c3c68, 0x092f56, 0x072445 });
            double sway = Math.Sin(t * 0.4) * 2;
            for (int i = 0; i < (int)Math.Ceiling(W / 22.0) + 1; i++)
                for (int y = 0; y < floor * 0.62; y++)
                    c.Fill(0xbeebff, 0.1 * (1 - y / (floor * 0.62)), Rd(i * 22 - 8 + y / 3.0 + sway), y, 5 + (i % 2) * 3, 1);
            Ridge(c, W, floor, 0x0d3760, 14, 16, 11, 7, scroll * 0.15);
            Ridge(c, W, floor, 0x0a2a4d, 6, 12, 47, 5, scroll * 0.35);
            for (int i = 0; i < 5; i++)
            {
                int fx = Rd(Mod(Hash(i * 7 + 3) % (uint)(W + 20) - t * (3 + i) - scroll * 0.2, W + 20)) - 10;
                int fy = 18 + (int)(Hash(i * 13 + 5) % (uint)Math.Max(10, floor - 70));
                R(c, 0x0f4674, fx, fy, 3, 2); R(c, 0x0f4674, fx + 3, fy); R(c, 0x0f4674, fx + 3, fy + 1);
            }
            double kx0 = scroll * 0.7;
            for (int cell = FloorDiv(kx0, 17) - 1; cell <= FloorDiv(kx0 + W, 17) + 1; cell++)
            {
                int x = Rd(cell * 17 + (Hash(cell + 90) % 9) - kx0);
                int kh = 12 + (int)(Hash(cell + 200) % 22);
                for (int y = 0; y < kh; y++)
                {
                    int w = Rd(Math.Sin(t * 1.2 + y * 0.35 + cell) * ((double)y / kh) * 1.6);
                    R(c, 0x1c7448, x + w, floor - y, 2, 1);
                    if (y % 4 == 1) R(c, 0x35b06e, x + w + (y % 8 == 1 ? 2 : -1), floor - y);
                }
            }
            R(c, 0xc9a86a, 0, floor, W, FloorH); R(c, 0xead7a0, 0, floor, W, 1);
            int s0 = (int)Math.Floor(scroll);
            for (int x = 0; x < W; x++)
            {
                int wx = x + s0;
                uint h = Hash(wx * 3 + 500);
                if (h % 3 == 0) R(c, h % 2 != 0 ? 0xa8874f : 0xead7a0, x, floor + 2 + (int)((h >> 4) % 6));
                if (Hash(wx + 700) % 37 == 0) { R(c, 0xf3b8c4, x, floor + 2, 2, 1); R(c, 0xf3b8c4, x - 1, floor + 3, 4, 1); }
            }
            for (int i = 0; i < 7; i++)
            {
                int bx = (int)(Hash(i + 31) % (uint)W);
                int by = Rd(Mod(Hash(i + 77) % (uint)floor - t * (5 + (i % 3) * 2), floor));
                int size = 1 + (i % 3 == 0 ? 1 : 0);
                c.Fill(0xdcf4ff, 0.8, bx + Rd(Math.Sin(t + i)), by, size, size);
            }
        }

        static void DeepBackground(PixelCanvas c, int W, int H, double scroll, double t)
        {
            int floor = H - FloorH;
            Bands(c, W, floor, new[] { 0x0a1230, 0x090f2a, 0x070c24, 0x060a1e, 0x050818, 0x040613 });
            double wx = W + 50 - Mod(t * 2.4, W + 170);
            int wy = Rd(floor * 0.32 + Math.Sin(t * 0.3) * 4);
            for (int i = 0; i < 44; i++)
            {
                int hh = Rd(7 * Math.Pow(Math.Sin(i / 44.0 * Math.PI), 0.7));
                R(c, 0x0d1740, wx + i, wy - hh, 1, hh * 2);
            }
            R(c, 0x0d1740, wx + 43, wy - 6, 3, 4); R(c, 0x0d1740, wx + 45, wy - 8, 3, 4); R(c, 0x0d1740, wx + 43, wy + 2, 3, 4); R(c, 0x0d1740, wx + 45, wy + 4, 3, 4);
            Ridge(c, W, floor, 0x0b1235, 20, 34, 311, 9, scroll * 0.12);
            Ridge(c, W, floor, 0x080d27, 8, 20, 173, 6, scroll * 0.3);
            for (int i = 0; i < 34; i++)
            {
                int x = Rd(Mod(Hash(i + 5) % (uint)W - t * (2 + (i % 3)) - scroll * 0.25, W));
                int y = Rd(Mod(Hash(i + 99) % (uint)floor + t * (3 + (i % 4)), floor));
                if (i % 5 == 0) c.Fill(0xc8e1ff, 0.7, x, y, 1, 1); else c.Fill(0xa0beeb, 0.35, x, y, 1, 1);
            }
            R(c, 0x0b0e1c, 0, floor, W, FloorH); R(c, 0x1b2140, 0, floor, W, 1);
            int s0 = (int)Math.Floor(scroll);
            for (int x = 0; x < W; x++)
            {
                uint h = Hash((x + s0) * 5 + 900);
                if (h % 4 == 0) R(c, 0x151a33, x, floor + 2 + (int)((h >> 4) % 6));
            }
        }

        /// <summary>Lights on the deep seabed, drawn after the darkness so they stay visible.</summary>
        static void DeepFloorGlow(PixelCanvas c, int W, int H, double scroll, double t)
        {
            int floor = H - FloorH;
            int s0 = (int)Math.Floor(scroll);
            for (int x = 0; x < W; x++)
            {
                int wx = x + s0;
                if (Hash(wx * 5 + 41) % 13 == 0) R(c, Hash(wx) % 2 != 0 ? 0xff7a2a : 0xffd24a, x, floor + 3 + (int)(Hash(wx + 8) % 4));
                if (Hash(wx + 1234) % 29 == 0)
                {
                    int col = Hash(wx + 2) % 2 != 0 ? 0x7df9ff : 0xff8ae2;
                    c.Alpha = 0.6 + 0.4 * Math.Sin(t * 2 + wx);
                    R(c, col, x, floor - 3, 1, 3); R(c, col, x - 1, floor - 4, 3, 1);
                    c.Alpha = 1;
                }
            }
        }

        static void IceBackground(PixelCanvas c, int W, int H, double scroll, double t)
        {
            int floor = H - FloorH;
            Bands(c, W, floor, new[] { 0xa9e2f2, 0x8fd6ec, 0x74c6e3, 0x5bb3d6, 0x479fc8, 0x3789b6, 0x2b74a1, 0x215f8a });
            for (int i = 0; i < (int)Math.Ceiling(W / 30.0) + 1; i++)
                for (int y = 0; y < floor * 0.7; y++)
                    c.Fill(0xffffff, 0.13 * (1 - y / (floor * 0.7)), Rd(i * 30 - 6 + y / 4.0 + Math.Sin(t * 0.3 + i) * 2), y, 4 + (i % 2) * 4, 1);
            Action<int, int, int, int, int, double> hang = (color, baseH, amp, seed, step, offset) =>
            {
                int start = (int)Math.Floor(offset);
                for (int x = 0; x < W; x++) R(c, color, x, 0, 1, baseH + (int)(Hash(seed + FloorDiv(x + start, step)) % (uint)amp));
            };
            hang(0x86cbe6, 10, 24, 71, 9, scroll * 0.12);
            hang(0x6dbbe0, 6, 13, 19, 6, scroll * 0.3);
            int ox = Rd(W + 40 - Mod(t * 5, W + 150));
            int oy = Rd(floor * 0.66 + Math.Sin(t * 0.5) * 5);
            for (int i = 0; i < 34; i++)
            {
                int hh = Rd(5 * Math.Pow(Math.Sin(i / 34.0 * Math.PI), 0.6));
                R(c, 0x1d4e75, ox + i, oy - hh, 1, hh * 2);
            }
            R(c, 0x1d4e75, ox + 15, oy - 9, 2, 5); R(c, 0x1d4e75, ox + 17, oy - 7, 2, 3);
            R(c, 0x1d4e75, ox + 33, oy - 4, 3, 3); R(c, 0x1d4e75, ox + 33, oy + 1, 3, 3);
            R(c, 0xd7eef8, ox + 5, oy - 2, 3, 1); R(c, 0xd7eef8, ox + 8, oy + 2, 8, 2);
            for (int i = 0; i < 22; i++)
            {
                int x = Rd(Mod((Hash(i + 15) % (uint)W) - t * (2 + (i % 3)) - scroll * 0.4, W));
                int y = Rd(Mod((Hash(i + 60) % (uint)floor) + Math.Sin(t * 2 + i) * 3, floor));
                R(c, i % 4 == 0 ? 0xffd0dc : 0xff9fb5, x, y);
            }
            R(c, 0x27496b, 0, floor, W, FloorH); R(c, 0xcfeaf5, 0, floor, W, 1);
            int s0 = (int)Math.Floor(scroll);
            for (int x = 0; x < W; x++)
            {
                int wx = x + s0;
                uint h = Hash(wx * 3 + 321);
                if (h % 3 == 0) R(c, h % 2 != 0 ? 0x3a6088 : 0xcfeaf5, x, floor + 2 + (int)((h >> 4) % 6));
                int th = 3 + (int)(Hash(FloorDiv(wx, 4) + 800) % 3);
                R(c, 0xf2fdff, x, 0, 1, th); R(c, 0xbfe9f7, x, th);
                if (Hash(wx + 444) % 19 == 0) R(c, 0x9fd5ea, x, 1, 1, th - 1);
            }
        }

        public static readonly Dictionary<string, Theme> Themes = new Dictionary<string, Theme>
        {
            { "reef", new Theme { Dark = false, Ceiling = 0, Background = ReefBackground } },
            { "deep", new Theme { Dark = true, Ceiling = 0, Background = DeepBackground, Glow = DeepFloorGlow } },
            { "ice", new Theme { Dark = false, Ceiling = 5, Background = IceBackground } },
        };
    }
}
