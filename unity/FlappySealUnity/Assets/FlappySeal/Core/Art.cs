using System;
using System.Collections.Generic;

namespace FlappySeal
{
    public struct RectD
    {
        public double X, Y, W, H;
        public RectD(double x, double y, double w, double h) { X = x; Y = y; W = w; H = h; }
    }

    public struct Pal
    {
        public int Base, Light, Dark;
        public Pal(int b, int l, int d) { Base = b; Light = l; Dark = d; }
    }

    public sealed class AnimalArt
    {
        public PixelCanvas[] Frames;
        public int W, H;
        public RectD Hit;
    }

    /// <summary>One thing in the water. Rects are its solid areas, with x relative to the obstacle.</summary>
    public sealed class Obstacle
    {
        public double X;
        public int W;
        public bool Passed;
        public Func<double, List<RectD>> Rects;
        public Action<PixelCanvas, double, double> Draw;
        /// <summary>Light that still shows in the dark of the deep map. May be null.</summary>
        public Action<PixelCanvas, double, double> Glow;
        /// <summary>Per-step behaviour for pieces that fall or charge. May be null.</summary>
        public Action<Obstacle, double> Update;
    }

    /// <summary>What the level file hands a piece when it is spawned.</summary>
    public sealed class PieceCtx
    {
        public int H, Ceiling, GapTop, GapBottom;
        /// <summary>Centre height for floating pieces.</summary>
        public double Y;
        public uint Seed;
        /// <summary>Samples a [low, high] range from the piece's entry in the level file.</summary>
        public Func<string, double, double, double> Num;
    }

    public sealed class PieceDef
    {
        public bool IsGap;
        public Func<PieceCtx, Obstacle> Build;
    }

    public sealed class Theme
    {
        public bool Dark;
        /// <summary>Thickness of a solid ceiling the player cannot rise through.</summary>
        public int Ceiling;
        public Action<PixelCanvas, int, int, double, double> Background;
        public Action<PixelCanvas, int, int, double, double> Glow;
    }

    /// <summary>
    /// Pixel art for the game, ported from src/pixel/art.ts. The two files are kept in step by hand;
    /// the harness compares their output pixel for pixel.
    /// </summary>
    public static partial class Art
    {
        public const int Ink = 0x05081a;
        public const int FloorH = 8;

        public static uint Hash(long n)
        {
            unchecked
            {
                uint x = ((uint)n ^ 0x9e3779b9u) * 0x85ebca6bu;
                x ^= x >> 13;
                x *= 0xc2b2ae35u;
                return x ^ (x >> 16);
            }
        }

        /// <summary>Rounds half up, as JavaScript's Math.round does.</summary>
        public static int Rd(double v) { return (int)Math.Floor(v + 0.5); }

        static void R(PixelCanvas c, int color, double x, double y, int w = 1, int h = 1)
        {
            c.Fill(color, Rd(x), Rd(y), w, h);
        }

        static double Mod(double n, double m) { return ((n % m) + m) % m; }

        static int FloorDiv(double a, double b) { return (int)Math.Floor(a / b); }

        /// <summary>Smooth-ish wobble along y, used to roughen silhouettes.</summary>
        static double Wob(long seed, int y, int amp = 1)
        {
            long a = Hash(seed + (y >> 2)) % (uint)(amp + 1);
            long b = Hash(seed + (y >> 2) + 1) % (uint)(amp + 1);
            return a + (b - a) * ((y & 3) / 4.0);
        }

        static void DrawMap(PixelCanvas c, string[] rows, Dictionary<char, int> colors, int x, int y, bool outline)
        {
            if (outline)
            {
                for (int ry = 0; ry < rows.Length; ry++)
                    for (int rx = 0; rx < rows[ry].Length; rx++)
                        if (rows[ry][rx] != '.') c.Fill(Ink, x + rx - 1, y + ry - 1, 3, 3);
            }
            for (int ry = 0; ry < rows.Length; ry++)
                for (int rx = 0; rx < rows[ry].Length; rx++)
                    if (rows[ry][rx] != '.') c.Fill(colors[rows[ry][rx]], x + rx, y + ry);
        }

        // ------------------------------------------------------------------ animals

        sealed class AnimalMap { public Dictionary<char, int> Colors; public string[] Rows; }

        static readonly Dictionary<string, AnimalMap> AnimalMaps = new Dictionary<string, AnimalMap>
        {
            { "seal", new AnimalMap {
                Colors = new Dictionary<char, int> { { 'b', 0x8a94a6 }, { 'w', 0xd9dee8 }, { 'd', 0x5d6677 }, { 'k', 0x111111 }, { 'e', 0xffffff } },
                Rows = new[] {
                    "................",
                    ".........bbbb...",
                    "........bbbbbb..",
                    "b......bbbekbbb.",
                    "bb...bbbbbbbbbbk",
                    "bbbbbbbbbbbbbbb.",
                    ".bbbbbbbbbbbbb..",
                    "..bbwwwwwwwbb...",
                    "...bwwwwwwbb....",
                    "....bb..bb......" } } },
            { "otter", new AnimalMap {
                Colors = new Dictionary<char, int> { { 'b', 0xa8744a }, { 'w', 0xecd6ad }, { 'd', 0x6e4a2c }, { 'k', 0x111111 }, { 'e', 0xffffff } },
                Rows = new[] {
                    "..........b...",
                    ".........bbbb.",
                    "........bbekww",
                    "d....bbbbbwwwk",
                    "ddbbbbbbbbbww.",
                    ".dbbbbbbbbbb..",
                    "....bwwwwwb...",
                    "....dd...dd..." } } },
            { "sealion", new AnimalMap {
                Colors = new Dictionary<char, int> { { 'b', 0x7d5638 }, { 'w', 0xc39a68 }, { 'd', 0x4a301f }, { 'k', 0x111111 }, { 'e', 0xffffff } },
                Rows = new[] {
                    "..............bbbb..",
                    ".............bbbbbb.",
                    ".............dbekbbb",
                    ".............bbbbwwk",
                    "............bbbbbww.",
                    "...........bbbbbb...",
                    "d.......bbbbbbbbb...",
                    "dd...bbbbbbbbbbbb...",
                    "ddbbbbbbbbbbbbbbb...",
                    ".dbbbbbbbbbbbbbb....",
                    "..bbbwwwwwwwbbb.....",
                    "...bbbwwwwwdddd.....",
                    "....bb.....ddddd....",
                    "............dd......" } } },
        };

        static readonly Dictionary<string, AnimalArt> AnimalCache = new Dictionary<string, AnimalArt>();

        /// <summary>Two-frame swim cycle: the second frame drops the tail by one pixel.</summary>
        public static AnimalArt Animal(string id)
        {
            AnimalArt art;
            if (AnimalCache.TryGetValue(id, out art)) return art;
            AnimalMap m = AnimalMaps.ContainsKey(id) ? AnimalMaps[id] : AnimalMaps["seal"];
            int w = m.Rows[0].Length, h = m.Rows.Length;
            var frames = new PixelCanvas[2];
            for (int f = 0; f < 2; f++)
            {
                frames[f] = new PixelCanvas(w, h + 1);
                for (int ry = 0; ry < h; ry++)
                    for (int rx = 0; rx < w; rx++)
                        if (m.Rows[ry][rx] != '.') frames[f].Fill(m.Colors[m.Rows[ry][rx]], rx, ry + (f == 1 && rx < 3 ? 1 : 0));
            }
            art = new AnimalArt { Frames = frames, W = w, H = h, Hit = new RectD(2, 2, w - 4, h - 4) };
            AnimalCache[id] = art;
            return art;
        }

        /// <summary>Draws an animal enlarged by a whole number, for the menus.</summary>
        public static void DrawAnimal(PixelCanvas c, string id, int x, int y, int scale, double alpha = 1)
        {
            AnimalMap m = AnimalMaps.ContainsKey(id) ? AnimalMaps[id] : AnimalMaps["seal"];
            for (int ry = 0; ry < m.Rows.Length; ry++)
                for (int rx = 0; rx < m.Rows[ry].Length; rx++)
                    if (m.Rows[ry][rx] != '.') c.Fill(m.Colors[m.Rows[ry][rx]], alpha, x + rx * scale, y + ry * scale, scale, scale);
        }

        public static int AnimalWidth(string id) { return (AnimalMaps.ContainsKey(id) ? AnimalMaps[id] : AnimalMaps["seal"]).Rows[0].Length; }
        public static int AnimalHeight(string id) { return (AnimalMaps.ContainsKey(id) ? AnimalMaps[id] : AnimalMaps["seal"]).Rows.Length; }

        // ------------------------------------------------------------------ shared obstacle helpers

        /// <summary>A column with a shaped silhouette: outline, lit left edge, shaded right edge, and matching hit areas.</summary>
        static void Column(PixelCanvas c, int cx, int y0, int y1, Func<int, double> hw, Pal p, List<RectD> rects)
        {
            Func<int, int> width = y => Math.Max(1, Rd(hw(y)));
            for (int y = y0; y <= y1; y++)
            {
                int w = width(y);
                R(c, Ink, cx - w - 1, y, w * 2 + 2, 1);
                R(c, p.Base, cx - w, y, w * 2, 1);
                R(c, p.Light, cx - w, y, Math.Max(1, Rd(w * 0.45)), 1);
                int sh = Math.Max(1, Rd(w * 0.4));
                R(c, p.Dark, cx + w - sh, y, sh, 1);
            }
            R(c, Ink, cx - width(y0), y0 - 1, width(y0) * 2, 1);
            R(c, Ink, cx - width(y1), y1 + 1, width(y1) * 2, 1);
            for (int y = y0; y <= y1; y += 3)
            {
                int w = 99;
                for (int i = y; i <= Math.Min(y1, y + 2); i++) w = Math.Min(w, width(i));
                rects.Add(new RectD(cx - w, y, w * 2, Math.Min(3, y1 - y + 1)));
            }
        }

        static Obstacle StaticObstacle(int w, int H, Action<PixelCanvas, List<RectD>> paint)
        {
            var cv = new PixelCanvas(w, H);
            var rects = new List<RectD>();
            paint(cv, rects);
            return new Obstacle { W = w, Rects = t => rects, Draw = (c, sx, t) => c.Draw(cv, Rd(sx), 0) };
        }

        /// <summary>A mover that bobs up and down; paint draws it with its top-left at (sx, y).</summary>
        static Obstacle Bobber(int w, int h, RectD hit, double baseY, double amp, double speed, uint seed,
            Action<PixelCanvas, int, int, double> paint, Action<PixelCanvas, int, int, double> glow)
        {
            double phase = (seed % 628) / 100.0;
            Func<double, int> yAt = t => Rd(baseY - h / 2.0 + amp * Math.Sin(t * speed + phase));
            var o = new Obstacle
            {
                W = w,
                Rects = t => new List<RectD> { new RectD(hit.X, yAt(t) + hit.Y, hit.W, hit.H) },
                Draw = (c, sx, t) => paint(c, Rd(sx), yAt(t), t),
            };
            if (glow != null) o.Glow = (c, sx, t) => glow(c, Rd(sx), yAt(t), t);
            return o;
        }

        // ------------------------------------------------------------------ currents and darkness

        /// <summary>A column of moving water: a faint tint, streaks running with the flow, and chevrons pointing its way.</summary>
        public static void DrawCurrent(PixelCanvas c, double sx, int w, int H, double force, double t, bool onLightWater)
        {
            int floor = H - FloorH;
            int X = Rd(sx);
            bool up = force < 0;
            int color = onLightWater ? (up ? 0xffffff : 0x3b2f8f) : (up ? 0x7df9ff : 0xc9a2ff);
            int dir = up ? -1 : 1;
            c.Alpha = onLightWater ? 0.14 : 0.1;
            R(c, color, X, 0, w, floor);
            c.Alpha = onLightWater ? 0.75 : 0.6;
            for (int i = 0; i * 3 < w - 1; i++)
            {
                double speed = 26 + (Hash(i * 5 + w) % 14);
                double y = Mod((Hash(i * 7 + w) % (uint)floor) + dir * t * speed, floor + 6) - 6;
                R(c, color, X + 1 + i * 3, y, 1, 5);
            }
            c.Alpha = 0.9;
            int cx = X + w / 2;
            for (int k = 0; k < 3; k++)
            {
                int y = Rd(Mod(k * (floor / 3.0) + dir * t * 18, floor));
                for (int j = 0; j < 3; j++) { R(c, color, cx - j, y + (up ? j : -j)); R(c, color, cx + j, y + (up ? j : -j)); }
            }
            c.Alpha = 1;
        }

        /// <summary>A banded pool of light around a point; everything outside it is dimmed.</summary>
        public static void DrawDarkness(PixelCanvas c, int W, int H, double cx, double cy)
        {
            double[][] bands = { new[] { 60, 0.16 }, new[] { 46, 0.16 }, new[] { 34, 0.14 } };
            for (int y = 0; y < H; y += 2)
            {
                for (int x = 0; x < W; x += 2)
                {
                    double dx = x + 1 - cx, dy = (y + 1 - cy) * 0.9;
                    double d = Math.Sqrt(dx * dx + dy * dy);
                    double a = 0;
                    foreach (var b in bands) if (d > b[0]) a += b[1];
                    if (d > 24 && d <= 34 && (x + y) % 4 == 0) a += 0.08;
                    if (a > 0) c.Fill(0x01020a, a, x, y, 2, 2);
                }
            }
        }
    }
}
