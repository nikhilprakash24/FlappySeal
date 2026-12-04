using System;

namespace FlappySeal
{
    /// <summary>A small RGBA image drawn in whole pixels. Everything in the game is painted onto these.</summary>
    public sealed class PixelCanvas
    {
        public readonly int W;
        public readonly int H;
        /// <summary>Four bytes per pixel (red, green, blue, alpha), top row first.</summary>
        public readonly byte[] Rgba;
        /// <summary>Opacity applied to every fill until it is set back to 1.</summary>
        public double Alpha = 1;

        public PixelCanvas(int w, int h)
        {
            W = Math.Max(1, w);
            H = Math.Max(1, h);
            Rgba = new byte[W * H * 4];
        }

        public void Clear()
        {
            Array.Clear(Rgba, 0, Rgba.Length);
        }

        public void Fill(int rgb, int x, int y, int w = 1, int h = 1)
        {
            Fill(rgb, 1.0, x, y, w, h);
        }

        public void Fill(int rgb, double alpha, int x, int y, int w, int h)
        {
            double a = alpha * Alpha;
            if (a <= 0 || w <= 0 || h <= 0) return;
            int x0 = Math.Max(0, x), y0 = Math.Max(0, y);
            int x1 = Math.Min(W, x + w), y1 = Math.Min(H, y + h);
            byte r = (byte)((rgb >> 16) & 255), g = (byte)((rgb >> 8) & 255), b = (byte)(rgb & 255);
            for (int py = y0; py < y1; py++)
            {
                int i = (py * W + x0) * 4;
                for (int px = x0; px < x1; px++, i += 4)
                {
                    if (a >= 1) { Rgba[i] = r; Rgba[i + 1] = g; Rgba[i + 2] = b; Rgba[i + 3] = 255; }
                    else Blend(i, r, g, b, a);
                }
            }
        }

        private void Blend(int i, byte r, byte g, byte b, double sa)
        {
            double da = Rgba[i + 3] / 255.0;
            double oa = sa + da * (1 - sa);
            if (oa <= 0) return;
            Rgba[i] = (byte)Math.Round((r * sa + Rgba[i] * da * (1 - sa)) / oa);
            Rgba[i + 1] = (byte)Math.Round((g * sa + Rgba[i + 1] * da * (1 - sa)) / oa);
            Rgba[i + 2] = (byte)Math.Round((b * sa + Rgba[i + 2] * da * (1 - sa)) / oa);
            Rgba[i + 3] = (byte)Math.Round(oa * 255);
        }

        /// <summary>Draws another canvas with its top-left at (dx, dy), respecting its transparency.</summary>
        public void Draw(PixelCanvas src, int dx, int dy)
        {
            for (int sy = 0; sy < src.H; sy++)
            {
                int y = dy + sy;
                if (y < 0 || y >= H) continue;
                for (int sx = 0; sx < src.W; sx++)
                {
                    int x = dx + sx;
                    if (x < 0 || x >= W) continue;
                    int s = (sy * src.W + sx) * 4;
                    byte sa = src.Rgba[s + 3];
                    if (sa == 0) continue;
                    int d = (y * W + x) * 4;
                    if (sa == 255)
                    {
                        Rgba[d] = src.Rgba[s]; Rgba[d + 1] = src.Rgba[s + 1]; Rgba[d + 2] = src.Rgba[s + 2]; Rgba[d + 3] = 255;
                    }
                    else Blend(d, src.Rgba[s], src.Rgba[s + 1], src.Rgba[s + 2], sa / 255.0);
                }
            }
        }

        /// <summary>Copies another canvas over this one, enlarged by a whole number, with hard pixel edges.</summary>
        public void DrawScaled(PixelCanvas src, int scale)
        {
            for (int y = 0; y < H; y++)
            {
                int sy = Math.Min(src.H - 1, y / scale);
                for (int x = 0; x < W; x++)
                {
                    int sx = Math.Min(src.W - 1, x / scale);
                    int s = (sy * src.W + sx) * 4, d = (y * W + x) * 4;
                    Rgba[d] = src.Rgba[s]; Rgba[d + 1] = src.Rgba[s + 1]; Rgba[d + 2] = src.Rgba[s + 2]; Rgba[d + 3] = 255;
                }
            }
        }
    }
}
