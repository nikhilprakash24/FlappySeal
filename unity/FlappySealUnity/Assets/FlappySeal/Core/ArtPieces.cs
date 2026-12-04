using System;
using System.Collections.Generic;

namespace FlappySeal
{
    public static partial class Art
    {
        static readonly Pal[] Corals =
        {
            new Pal(0xe76e55, 0xf7a593, 0xb84a36),
            new Pal(0xf0a23a, 0xf8d27e, 0xb56f1c),
            new Pal(0xa565d8, 0xd2aaf2, 0x6f3aa3),
            new Pal(0x2fb7a3, 0x93ead9, 0x1b7f73),
        };
        static readonly Pal Rock = new Pal(0x42578a, 0x6c83bb, 0x283a66);
        static readonly Pal Wood = new Pal(0x8a5a2b, 0xb9824a, 0x5c3a1a);
        static readonly Pal Basalt = new Pal(0x1f2640, 0x343f68, 0x0c0f1e);
        static readonly Pal DeepRock = new Pal(0x232a4a, 0x3a4674, 0x11152a);
        static readonly Pal Bone = new Pal(0xd9d2b4, 0xfffbe6, 0x9c9478);
        static readonly Pal Ice = new Pal(0xa8dcf0, 0xeefcff, 0x5fa8cf);
        static readonly Pal IceDeep = new Pal(0x7fbfe2, 0xd8f4ff, 0x3f85b3);
        static readonly int[] Weed = { 0x1c7448, 0x35b06e };

        /// <summary>Branching coral: a tapering trunk, a crown of fingers, side branches with bulb tips, polyps.</summary>
        static void PaintCoral(PixelCanvas c, int cx, int top, int floor, uint seed, List<RectD> rects)
        {
            Pal p = Corals[seed % (uint)Corals.Length];
            int trunkTop = top + 4;
            Func<int, double> hw = y => Math.Min(6, 1.5 + (y - trunkTop) * 0.5) + Wob((long)seed + 9, y);
            int i = (int)(seed % 2);
            for (int by = floor - 10; by > trunkTop + 9; by -= 11, i++)
            {
                int dir = i % 2 != 0 ? 1 : -1;
                int bx = cx + dir * Rd(hw(by));
                for (int j = 0; j < 6; j++) R(c, Ink, bx + dir * j - 1, by - j - 1, 3, 4);
                for (int j = 0; j < 6; j++) R(c, j < 2 ? p.Dark : p.Base, bx + dir * j, by - j, 1, 2);
                R(c, Ink, bx + dir * 6 - 2, by - 9, 4, 4);
                R(c, p.Light, bx + dir * 6 - 1, by - 8, 2, 2);
                rects.Add(new RectD(Math.Min(bx, bx + dir * 6) - 1, by - 7, 7, 7));
            }
            Column(c, cx, trunkTop, floor - 1, hw, p, rects);
            int[][] crown = { new[] { -3, 2 + (int)(seed % 3) }, new[] { 0, 0 }, new[] { 3, 1 + (int)((seed >> 2) % 3) } };
            foreach (var f in crown)
            {
                int y = top + f[1];
                R(c, Ink, cx + f[0] - 2, y - 1, 4, trunkTop - y + 2);
                R(c, p.Base, cx + f[0] - 1, y, 2, trunkTop - y + 1);
                R(c, p.Light, cx + f[0] - 1, y, 1, 2);
            }
            rects.Add(new RectD(cx - 4, top + 1, 8, 3));
            for (int y = trunkTop + 3; y < floor - 2; y += 3)
            {
                int w = Rd(hw(y));
                R(c, p.Light, cx - w + 2 + (int)(Hash((long)seed + y) % (uint)Math.Max(1, w * 2 - 4)), y);
                if (Hash((long)seed + y * 3) % 3 == 0) R(c, p.Dark, cx - 1 + (int)(Hash((long)seed + y * 5) % 3), y + 1);
            }
            R(c, Ink, cx - 10, floor - 3, 5, 3); R(c, 0x7f8fb5, cx - 9, floor - 2, 3, 2);
            R(c, Ink, cx + 7, floor - 2, 4, 2); R(c, 0x5f6f95, cx + 8, floor - 1, 2, 1);
        }

        /// <summary>Layered rock hanging from above, with barnacles and, where given, trailing weed.</summary>
        static void PaintRock(PixelCanvas c, int cx, int bottom, uint seed, List<RectD> rects, Pal p, int[] weed)
        {
            Func<int, double> hw = y => 9 - 7 * Math.Pow((double)y / bottom, 2) + Wob(seed, y);
            Column(c, cx, 0, bottom - 1, hw, p, rects);
            for (int y = 4; y < bottom - 3; y += 6)
            {
                int w = Rd(hw(y));
                R(c, p.Dark, cx - w + 1, y, Math.Max(1, w * 2 - 3), 1);
                if (Hash((long)seed + y) % 2 != 0) R(c, p.Light, cx - w + 2 + (int)(Hash((long)seed + y * 7) % (uint)Math.Max(1, w)), y + 2, 2, 1);
            }
            R(c, Ink, cx - 1, bottom, 2, 1);
            if (weed == null) return;
            for (int i = 0; i < 4; i++)
            {
                int y = 3 + (int)(Hash((long)seed + i * 17) % (uint)Math.Max(4, bottom - 14));
                int side = i % 2 != 0 ? 1 : -1;
                int x = cx + side * (Rd(hw(y)) - 1);
                int len = 4 + (int)(Hash((long)seed + i) % 5);
                for (int j = 0; j < len; j++) R(c, j % 2 != 0 ? weed[1] : weed[0], x + (j % 4 == 3 ? side : 0), y + j + 1);
            }
        }

        static Obstacle ReefGap(int H, int gapTop, int gapBottom, uint seed)
        {
            return StaticObstacle(34, H, (c, rects) =>
            {
                PaintRock(c, 17, gapTop, seed, rects, Rock, Weed);
                PaintCoral(c, 17, gapBottom, H - FloorH, seed, rects);
            });
        }

        /// <summary>Reef variant: a cluster of open-mouthed tube corals under the rock.</summary>
        static Obstacle TubeGap(int H, int gapTop, int gapBottom, uint seed)
        {
            int floor = H - FloorH;
            return StaticObstacle(34, H, (c, rects) =>
            {
                PaintRock(c, 17, gapTop, seed, rects, Rock, Weed);
                Pal p = Corals[(seed >> 3) % (uint)Corals.Length];
                R(c, Ink, 4, floor - 4, 26, 4); R(c, p.Dark, 5, floor - 3, 24, 3);
                int[][] tubes = { new[] { -8, 9 + (int)(seed % 6) }, new[] { -3, 0 }, new[] { 3, 5 + (int)((seed >> 4) % 6) }, new[] { 8, 13 + (int)((seed >> 6) % 6) } };
                for (int i = 0; i < tubes.Length; i++)
                {
                    int top = Math.Min(floor - 6, gapBottom + tubes[i][1]);
                    int cx = 17 + tubes[i][0];
                    R(c, Ink, cx - 3, top - 1, 6, floor - top + 1);
                    R(c, p.Base, cx - 2, top, 4, floor - top);
                    R(c, p.Light, cx - 2, top, 1, floor - top);
                    R(c, p.Dark, cx + 1, top, 1, floor - top);
                    R(c, Ink, cx - 1, top, 2, 2);
                    for (int y = top + 5 + i; y < floor - 1; y += 6) R(c, p.Dark, cx - 2, y, 4, 1);
                    rects.Add(new RectD(cx - 2, top, 4, floor - top));
                }
            });
        }

        static readonly string[] Anchor =
        {
            "....ooo....",
            "....o.o....",
            "....ooo....",
            ".....s.....",
            "..sssssss..",
            ".....s.....",
            ".....s.....",
            "s....s....s",
            "ss...s...ss",
            ".sssssssss.",
            "..sss.sss..",
        };

        /// <summary>A shipwreck: an anchor hanging on its chain above, a broken mast with a torn sail below.</summary>
        static Obstacle WreckGap(int H, int gapTop, int gapBottom, uint seed)
        {
            int floor = H - FloorH;
            return StaticObstacle(34, H, (c, rects) =>
            {
                const int cx = 17;
                int ay = gapTop - Anchor.Length;
                for (int y = 0; y < ay; y++)
                {
                    bool link = y % 4 < 2;
                    R(c, Ink, cx - (link ? 2 : 1), y, link ? 4 : 2, 1);
                    R(c, link ? 0x9aa6c2 : 0x566080, cx - (link ? 1 : 0), y, link ? 2 : 1, 1);
                }
                DrawMap(c, Anchor, new Dictionary<char, int> { { 'o', 0xc3cde6 }, { 's', 0x8f9bb8 } }, cx - 5, ay, true);
                R(c, 0xc3cde6, cx - 5, ay + 7, 1, 2); R(c, 0x566080, cx + 4, ay + 9, 2, 1);
                rects.Add(new RectD(cx - 1, 0, 2, ay)); rects.Add(new RectD(cx - 1, ay, 3, 10));
                rects.Add(new RectD(cx - 3, ay + 4, 7, 1)); rects.Add(new RectD(cx - 5, ay + 7, 11, 3));

                int top = gapBottom;
                R(c, Ink, cx - 2, top, 5, floor - top); R(c, Wood.Base, cx - 1, top + 1, 3, floor - top - 1);
                R(c, Wood.Light, cx - 1, top + 1, 1, floor - top - 1); R(c, Wood.Dark, cx + 1, top + 1, 1, floor - top - 1);
                for (int y = top + 5; y < floor; y += 7) R(c, Wood.Dark, cx - 1, y, 3, 1);
                rects.Add(new RectD(cx - 1, top + 1, 3, floor - top - 1));
                int yy = top + 5;
                R(c, Ink, cx - 9, yy - 1, 19, 4); R(c, Wood.Base, cx - 8, yy, 17, 2); R(c, Wood.Light, cx - 8, yy, 17, 1);
                rects.Add(new RectD(cx - 8, yy, 17, 2));
                for (int x = -7; x <= 7; x++)
                {
                    int len = 4 + (int)(Hash((long)seed + x * 13) % 5);
                    R(c, Ink, cx + x, yy + 2, 1, len + 1);
                    R(c, x % 4 == 0 ? 0xc9bd98 : 0xefe6c8, cx + x, yy + 2, 1, len);
                }
                R(c, 0x0d3760, cx - 4 + (int)(seed % 5), yy + 4, 2, 2);
                rects.Add(new RectD(cx - 7, yy + 2, 15, 5));
                int ny = Math.Min(floor - 8, top + 18);
                R(c, Ink, cx - 6, ny - 1, 13, 6); R(c, Wood.Dark, cx - 5, ny, 11, 4); R(c, Wood.Base, cx - 5, ny, 11, 1);
                for (int x = -4; x <= 4; x += 2) R(c, Wood.Light, cx + x, ny + 1, 1, 3);
                rects.Add(new RectD(cx - 5, ny, 11, 4));
                R(c, Ink, cx - 12, floor - 5, 25, 5); R(c, Wood.Dark, cx - 11, floor - 4, 23, 4);
                R(c, Wood.Base, cx - 11, floor - 4, 23, 1);
                for (int x = -9; x <= 9; x += 6) R(c, 0xc3cde6, cx + x, floor - 2);
                rects.Add(new RectD(cx - 11, floor - 4, 23, 4));
            });
        }

        static Obstacle Jellyfish(double baseY, uint seed, bool glowing, double amp, double speed)
        {
            Pal p = seed % 2 != 0 ? new Pal(0xf29bd8, 0xffd9f3, 0xb85aa8) : new Pal(0x7fd6f2, 0xd9f6ff, 0x3f8fb5);
            int[] dome = { 3, 4, 5, 5, 5, 5 };
            int[] strands = { -4, -1, 2, 4 };
            Action<PixelCanvas, int, int, double> paint = (c, sx, y, t) =>
            {
                int cx = sx + 6;
                for (int i = 0; i < dome.Length; i++)
                {
                    R(c, Ink, cx - dome[i] - 1, y + i, dome[i] * 2 + 3, 1);
                    R(c, p.Base, cx - dome[i], y + i, dome[i] * 2 + 1, 1);
                }
                R(c, Ink, cx - 3, y - 1, 7, 1); R(c, Ink, cx - 5, y + 6, 11, 1);
                R(c, p.Light, cx - 2, y + 1, 3, 1); R(c, p.Light, cx - 3, y + 2, 2, 2);
                R(c, p.Dark, cx - 4, y + 5, 9, 1);
                for (int i = 0; i < strands.Length; i++)
                {
                    for (int j = 0; j < 6 + (i % 2); j++)
                    {
                        int sway = Rd(Math.Sin(t * 3 + i + j * 0.7));
                        R(c, j % 3 == 2 ? p.Light : p.Dark, cx + strands[i] + sway, y + 7 + j);
                    }
                }
            };
            return Bobber(13, 14, new RectD(2, 0, 9, 9), baseY, amp, speed, seed, paint, glowing ? paint : null);
        }

        static readonly string[] Angler =
        {
            "..L...........",
            ".L.s..........",
            "....s.........",
            "....sbbbbb....",
            "..hhbbbbbbb...",
            ".hebbbbbbbbb.b",
            "wbbbbbbbbbbbbb",
            "bwbwbbbbbbbd.b",
            ".bbbbbbbbbd...",
            "...dddddd.....",
        };
        static readonly Dictionary<char, int> AnglerColors = new Dictionary<char, int>
        {
            { 'b', 0x5a48a6 }, { 'h', 0x8672d6 }, { 'd', 0x33286a }, { 's', 0xa99be0 }, { 'w', 0xf4f1ff }, { 'e', 0xffe04a }, { 'L', 0xfff7a8 },
        };

        /// <summary>Anglerfish facing the player, with a lure that stays lit in the dark.</summary>
        static Obstacle Anglerfish(double baseY, uint seed, double amp, double speed)
        {
            Action<PixelCanvas, int, int, double> paint = (c, sx, y, t) => DrawMap(c, Angler, AnglerColors, sx, y, true);
            Action<PixelCanvas, int, int, double> glow = (c, sx, y, t) =>
            {
                double pulse = 0.5 + 0.5 * Math.Sin(t * 4 + seed);
                c.Alpha = 0.12 + pulse * 0.1; R(c, 0xfff7a8, sx - 3, y - 4, 9, 9);
                c.Alpha = 0.25 + pulse * 0.15; R(c, 0xfff7a8, sx - 1, y - 2, 5, 5);
                c.Alpha = 1;
                R(c, 0xfff7a8, sx + 1, y, 2, 2); R(c, 0xffffff, sx + 1, y);
                R(c, 0xffe04a, sx + 2, y + 5); R(c, 0xf4f1ff, sx, y + 6); R(c, 0xf4f1ff, sx + 1, y + 7); R(c, 0xf4f1ff, sx + 3, y + 7);
            };
            return Bobber(15, 10, new RectD(1, 3, 12, 6), baseY, amp, speed, seed, paint, glow);
        }

        static readonly int[] MineSteel = { 0x59647f, 0x2b3349, 0x161b2b, 0x8c97b3 };
        static readonly int[] MineRust = { 0x6b4a3a, 0x3a2a24, 0x1c1412, 0xa37a5c };
        static readonly int[] MineFrost = { 0xb9dcec, 0x6f9fc0, 0x3d6a8c, 0xf2fdff };

        /// <summary>A spiked mine tethered to the seabed. Only the mine is solid, so it can be passed above or below.</summary>
        static Obstacle Mine(int H, int cy, int[] body)
        {
            int floor = H - FloorH;
            const int cx = 8;
            int[][] spikes = { new[] { 0, -8 }, new[] { 0, 7 }, new[] { -8, 0 }, new[] { 7, 0 }, new[] { -6, -6 }, new[] { 5, -6 }, new[] { -6, 5 }, new[] { 5, 5 } };
            var cv = new PixelCanvas(17, H);
            for (int y = cy + 6; y < floor; y++) R(cv, y % 3 == 0 ? 0x3b4560 : 0x9aa6c2, cx - (y % 3 == 0 ? 1 : 0), y, y % 3 == 0 ? 2 : 1, 1);
            R(cv, Ink, cx - 4, floor - 3, 8, 3); R(cv, 0x5b6680, cx - 3, floor - 2, 6, 2);
            foreach (var s in spikes) R(cv, Ink, cx + s[0] - 1, cy + s[1] - 1, 3, 3);
            for (int y = -6; y <= 6; y++) for (int x = -6; x <= 6; x++) if (x * x + y * y <= 42) R(cv, Ink, cx + x, cy + y);
            for (int y = -5; y <= 5; y++) for (int x = -5; x <= 5; x++)
                if (x * x + y * y <= 28) R(cv, x + y < -3 ? body[0] : x + y > 4 ? body[2] : body[1], cx + x, cy + y);
            foreach (var s in spikes) R(cv, body[3], cx + s[0], cy + s[1]);
            R(cv, body[3], cx - 3, cy - 3, 2, 1); R(cv, body[3], cx - 3, cy - 2);
            Action<PixelCanvas, int, double> light = (c, sx, t) =>
            {
                bool on = (int)Math.Floor(t * 3) % 2 == 0;
                R(c, on ? 0xff4d4d : 0x7a1f1f, sx + cx - 1, cy - 1, 2, 2);
                if (on) R(c, 0xffd0d0, sx + cx - 1, cy - 1);
            };
            var rects = new List<RectD> { new RectD(cx - 5, cy - 5, 11, 11) };
            return new Obstacle
            {
                W = 17,
                Rects = t => rects,
                Draw = (c, sx, t) => { c.Draw(cv, Rd(sx), 0); light(c, Rd(sx), t); },
                Glow = (c, sx, t) =>
                {
                    if ((int)Math.Floor(t * 3) % 2 != 0) return;
                    c.Alpha = 0.2; R(c, 0xff4d4d, Rd(sx) + cx - 4, cy - 4, 8, 8); c.Alpha = 1;
                    light(c, Rd(sx), t);
                },
            };
        }

        /// <summary>Deep map: a volcanic vent chimney below, rock studded with glowing life above.</summary>
        static Obstacle VentGap(int H, int gapTop, int gapBottom, uint seed)
        {
            int floor = H - FloorH;
            const int cx = 18;
            var rects = new List<RectD>();
            var cv = new PixelCanvas(36, H);
            PaintRock(cv, cx, gapTop, seed, rects, DeepRock, null);
            Func<int, double> hw = y => Math.Min(8, 3 + (y - gapBottom) / 9) + Wob((long)seed + 5, y);
            Column(cv, cx, gapBottom + 1, floor - 1, hw, Basalt, rects);
            var cracks = new List<int[]>();
            for (int k = 0; k < 2; k++)
            {
                int x = cx - 1 + k * 2;
                for (int y = gapBottom + 3 + k * 5; y < floor - 1; y++)
                {
                    if (Hash((long)seed + y * 7 + k) % 3 == 0) x += (int)(Hash((long)seed + y + k * 9) % 3) - 1;
                    int lim = Rd(hw(y)) - 2;
                    x = Math.Max(cx - lim, Math.Min(cx + lim, x));
                    if (Hash((long)seed + y * 11 + k) % 5 != 0) cracks.Add(new[] { x, y, y % 3 == 0 ? 0xffd24a : 0xff7a2a });
                }
            }
            foreach (var k in cracks) R(cv, k[2], k[0], k[1]);
            R(cv, 0xffb347, cx - 2, gapBottom + 1, 4, 1); R(cv, 0xff7a2a, cx - 2, gapBottom + 2, 4, 1);
            var dots = new List<int[]>();
            for (int i = 0; i < 9; i++)
            {
                int y = 2 + (int)(Hash((long)seed + i * 31) % (uint)Math.Max(3, gapTop - 5));
                int w = Math.Max(1, Rd(9 - 7 * Math.Pow((double)y / gapTop, 2)) - 1);
                dots.Add(new[] { cx - w + (int)(Hash((long)seed + i * 57) % (uint)(w * 2)), y, i });
            }
            return new Obstacle
            {
                W = 36,
                Rects = t => rects,
                Draw = (c, sx, t) =>
                {
                    int X = Rd(sx);
                    c.Draw(cv, X, 0);
                    for (int i = 0; i < 4; i++)
                    {
                        double rise = (t * 7 + i * 3.1) % 9;
                        c.Alpha = 0.45 * (1 - rise / 9);
                        R(c, 0x56608c, X + cx - 1 + Rd(Math.Sin(t * 2 + i) * 1.5), gapBottom - rise, 2, 2);
                    }
                    c.Alpha = 1;
                },
                Glow = (c, sx, t) =>
                {
                    int X = Rd(sx);
                    foreach (var k in cracks) R(c, k[2], X + k[0], k[1]);
                    R(c, 0xffb347, X + cx - 2, gapBottom + 1, 4, 1);
                    foreach (var d in dots)
                    {
                        c.Alpha = 0.45 + 0.55 * Math.Abs(Math.Sin(t * 1.3 + d[2]));
                        R(c, d[2] % 3 != 0 ? 0x7df9ff : 0xff8ae2, X + d[0], d[1]);
                    }
                    c.Alpha = 1;
                },
            };
        }

        /// <summary>Deep map: the ribcage of a whale fall, ribs curving in from the seabed and from above.</summary>
        static Obstacle RibsGap(int H, int gapTop, int gapBottom, uint seed)
        {
            int floor = H - FloorH;
            return StaticObstacle(34, H, (c, rects) =>
            {
                const int cx = 17;
                Action<int, int, int> rib = (from, to, side) =>
                {
                    int len = Math.Abs(to - from);
                    int step = to > from ? 1 : -1;
                    for (int i = 0; i <= len; i++)
                    {
                        int y = from + i * step;
                        double k = (double)i / len;
                        int x = cx + side * (3 + Rd(7 * Math.Sin(k * Math.PI * 0.8)));
                        int thick = k > 0.85 ? 1 : 2;
                        R(c, Ink, x - 1, y, thick + 2, 1);
                        R(c, Bone.Base, x, y, thick, 1);
                        R(c, side < 0 ? Bone.Light : Bone.Dark, x + (side < 0 ? 0 : thick - 1), y);
                        if (i % 3 == 0) rects.Add(new RectD(x, Math.Min(y, y + step * 2), thick, 3));
                    }
                    R(c, Ink, cx + side * (3 + Rd(7 * Math.Sin(0.8 * Math.PI))) - 1, to + step, 3, 1);
                };
                R(c, Ink, cx - 8, floor - 4, 17, 4);
                for (int x = -7; x <= 5; x += 4) { R(c, Bone.Base, cx + x, floor - 3, 3, 3); R(c, Bone.Light, cx + x, floor - 3, 3, 1); }
                rects.Add(new RectD(cx - 7, floor - 3, 15, 3));
                R(c, Ink, cx - 8, 0, 17, 4);
                for (int x = -7; x <= 5; x += 4) { R(c, Bone.Base, cx + x, 0, 3, 3); R(c, Bone.Dark, cx + x, 2, 3, 1); }
                rects.Add(new RectD(cx - 7, 0, 15, 3));
                foreach (int side in new[] { -1, 1 }) { rib(floor - 4, gapBottom, side); rib(3, gapTop - 1, side); }
                if (seed % 2 != 0) { R(c, 0x7df9ff, cx - 9, floor - 1); R(c, 0xff8ae2, cx + 8, floor - 2); }
            });
        }

        /// <summary>Ice map: an ice stalactite above and a frozen spire below.</summary>
        static Obstacle IceGap(int H, int gapTop, int gapBottom, uint seed)
        {
            int floor = H - FloorH;
            return StaticObstacle(34, H, (c, rects) =>
            {
                PaintRock(c, 17, gapTop, seed, rects, Ice, null);
                for (int y = 3; y < gapTop - 4; y += 5)
                {
                    int w = Math.Max(1, Rd(9 - 7 * Math.Pow((double)y / gapTop, 2)) - 2);
                    R(c, 0xffffff, 17 - w + (int)(Hash((long)seed + y) % (uint)Math.Max(1, w)), y, 1, 2);
                }
                Func<int, double> hw = y => Math.Min(7, 1 + (y - gapBottom) * 0.42) + Wob((long)seed + 3, y);
                Column(c, 17, gapBottom + 1, floor - 1, hw, IceDeep, rects);
                R(c, Ink, 16, gapBottom, 2, 1);
                for (int y = gapBottom + 4; y < floor - 2; y += 5)
                {
                    int w = Rd(hw(y));
                    if (w > 2) R(c, 0xffffff, 17 - w + 1 + (int)(Hash((long)seed + y * 3) % (uint)Math.Max(1, w)), y, 1, 2);
                }
            });
        }

        /// <summary>Ice map: a keel of ice hanging from the shelf that pumps up and down.</summary>
        static Obstacle IceKeel(double baseY, uint seed, double amp, double speed)
        {
            double phase = (seed % 628) / 100.0;
            const int cx = 7;
            Func<double, int> bottom = t => Rd(baseY + amp * Math.Sin(t * speed + phase));
            return new Obstacle
            {
                W = 15,
                Rects = t =>
                {
                    int b = bottom(t);
                    return new List<RectD> { new RectD(cx - 5, 0, 11, Math.Max(1, b - 4)), new RectD(cx - 2, b - 4, 5, 4) };
                },
                Draw = (c, sx, t) =>
                {
                    int X = Rd(sx);
                    int b = bottom(t);
                    for (int y = 0; y <= b; y++)
                    {
                        int hw = Math.Min(6, 1 + (b - y));
                        R(c, Ink, X + cx - hw - 1, y, hw * 2 + 3, 1);
                        R(c, Ice.Base, X + cx - hw, y, hw * 2 + 1, 1);
                        R(c, Ice.Light, X + cx - hw, y, Math.Max(1, Rd(hw * 0.5)), 1);
                        int sh = Math.Max(1, Rd(hw * 0.4));
                        R(c, Ice.Dark, X + cx + hw - sh + 1, y, sh, 1);
                        if ((y + (int)(seed % 5)) % 7 == 0 && hw > 3) R(c, Ice.Dark, X + cx - hw + 1, y, hw * 2 - 1, 1);
                    }
                    R(c, Ink, X + cx, b + 1);
                },
            };
        }

        /// <summary>Ice map: an icicle that trembles, then drops once the player comes within trigger pixels.</summary>
        static Obstacle FallingIcicle(int H, uint seed, double trigger, double accel, int ceiling)
        {
            int floor = H - FloorH;
            int len = 11 + (int)(seed % 4);
            double y = ceiling - 1, vy = 0;
            int state = 0;              // 0 hanging, 1 falling, 2 broken
            bool shaking = false;
            int shards = 0;
            Func<int, int> halfWidth = i => i < len - 6 ? 2 : i < len - 3 ? 1 : 0;
            return new Obstacle
            {
                W = 7,
                Rects = t => state == 2 ? new List<RectD>() : new List<RectD> { new RectD(2, y, 3, len - 2) },
                Update = (self, playerX) =>
                {
                    double d = self.X - playerX;
                    if (state == 0)
                    {
                        shaking = d < trigger + 14;
                        if (d < trigger) state = 1;
                    }
                    else if (state == 1)
                    {
                        vy = Math.Min(3, vy + accel);
                        y += vy;
                        if (y + len >= floor) { state = 2; shards = 18; }
                    }
                    else if (shards > 0) shards--;
                },
                Draw = (c, sx, t) =>
                {
                    int X = Rd(sx) + 3 + (state == 0 && shaking ? Rd(Math.Sin(t * 40)) : 0);
                    if (state == 2)
                    {
                        for (int i = 0; shards > 0 && i < 5; i++) R(c, Ice.Light, X - 4 + i * 2, floor - 2 - (i % 2 != 0 ? (18 - shards) / 4 : 0), 1, 2);
                        R(c, Ice.Base, X - 2, floor - 1, 5, 1);
                        return;
                    }
                    int Y = Rd(y);
                    for (int i = 0; i < len; i++)
                    {
                        int hw = halfWidth(i);
                        R(c, Ink, X - hw - 1, Y + i, hw * 2 + 3, 1);
                        R(c, Ice.Base, X - hw, Y + i, hw * 2 + 1, 1);
                        R(c, Ice.Light, X - hw, Y + i);
                        if (hw > 0) R(c, Ice.Dark, X + hw, Y + i);
                    }
                    R(c, Ink, X, Y + len);
                },
            };
        }

        static readonly string[] NarwhalMap =
        {
            "..............bbbb....",
            ".........bbbbbbbbbb...",
            "ttttttttbbebbbbbbbbb.b",
            ".......wbbbbbdbbbbbbbb",
            "........wwwwbbbbbbb..b",
            "..........wwwwww......",
        };
        static readonly Dictionary<char, int> NarwhalColors = new Dictionary<char, int>
        {
            { 't', 0xf4efe0 }, { 'b', 0x8fa3b8 }, { 'w', 0xe6eef5 }, { 'e', 0x111111 }, { 'd', 0x6f8298 },
        };

        /// <summary>Ice map: a narwhal that charges, closing faster than the scenery scrolls.</summary>
        static Obstacle Narwhal(double y, double charge)
        {
            int top = Rd(y) - 3;
            var rects = new List<RectD> { new RectD(0, top + 2, 8, 1), new RectD(8, top + 1, 12, 4) };
            return new Obstacle
            {
                W = 22,
                Rects = t => rects,
                Update = (self, playerX) => { self.X -= charge; },
                Draw = (c, sx, t) => DrawMap(c, NarwhalMap, NarwhalColors, Rd(sx), top, true),
            };
        }

        static PieceDef Gap(Func<PieceCtx, Obstacle> build) { return new PieceDef { IsGap = true, Build = build }; }
        static PieceDef Float(Func<PieceCtx, Obstacle> build) { return new PieceDef { IsGap = false, Build = build }; }

        /// <summary>
        /// Every piece a level file can name. Gap pieces fill the screen top and bottom around an opening;
        /// floating pieces sit at a height and can be passed above or below.
        /// </summary>
        public static readonly Dictionary<string, PieceDef> Pieces = new Dictionary<string, PieceDef>
        {
            { "coralRock", Gap(k => ReefGap(k.H, k.GapTop, k.GapBottom, k.Seed)) },
            { "tubeCoral", Gap(k => TubeGap(k.H, k.GapTop, k.GapBottom, k.Seed)) },
            { "wreck", Gap(k => WreckGap(k.H, k.GapTop, k.GapBottom, k.Seed)) },
            { "vent", Gap(k => VentGap(k.H, k.GapTop, k.GapBottom, k.Seed)) },
            { "ribs", Gap(k => RibsGap(k.H, k.GapTop, k.GapBottom, k.Seed)) },
            { "iceGap", Gap(k => IceGap(k.H, k.GapTop, k.GapBottom, k.Seed)) },
            { "jellyfish", Float(k => Jellyfish(k.Y, k.Seed, false, k.Num("bob", 10, 16), k.Num("bobSpeed", 1.2, 1.8))) },
            { "glowJelly", Float(k => Jellyfish(k.Y, k.Seed, true, k.Num("bob", 10, 16), k.Num("bobSpeed", 1.2, 1.8))) },
            { "anglerfish", Float(k => Anglerfish(k.Y, k.Seed, k.Num("bob", 9, 15), k.Num("bobSpeed", 1.2, 1.7))) },
            { "iceKeel", Float(k => IceKeel(k.Y, k.Seed, k.Num("bob", 8, 14), k.Num("bobSpeed", 1, 1.5))) },
            { "fallingIcicle", Float(k => FallingIcicle(k.H, k.Seed, k.Num("trigger", 26, 36), k.Num("fallAccel", 0.045, 0.06), k.Ceiling)) },
            { "narwhal", Float(k => Narwhal(k.Y, k.Num("charge", 0.3, 0.5))) },
            { "mine", Float(k => Mine(k.H, Rd(k.Y), MineSteel)) },
            { "rustMine", Float(k => Mine(k.H, Rd(k.Y), MineRust)) },
            { "frostMine", Float(k => Mine(k.H, Rd(k.Y), MineFrost)) },
        };
    }
}
