using SkiaSharp;

namespace IrisStudio.Api.Services;

/// <summary>Receipts are checked by encoded content, bounded in decoded size, and given a 16px preview.</summary>
public static class ImageService
{
    public const long MaxBytes = 5 * 1024 * 1024;
    private const long MaxPixels = 20_000_000;

    public static Task<string?> DetectAsync(Stream stream, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        stream.Position = 0;
        using var managed = new SKManagedStream(stream, false);
        using var codec = SKCodec.Create(managed);
        var type = codec?.EncodedFormat switch
        {
            SKEncodedImageFormat.Jpeg => "image/jpeg",
            SKEncodedImageFormat.Png => "image/png",
            SKEncodedImageFormat.Webp => "image/webp",
            _ => null,
        };
        stream.Position = 0;
        return Task.FromResult(type);
    }

    /// <summary>
    /// Re-encodes an upload as WebP: EXIF orientation applied, longest side ≤ <paramref name="maxSide"/> px. Only pixels are
    /// written, so EXIF/GPS metadata never survives. Callers keep the original in memory and never store it.
    /// </summary>
    public static Task<(byte[] Bytes, int Width, int Height)> ToWebpAsync(Stream stream, CancellationToken ct, int maxSide = 2000, int quality = 80)
    {
        ct.ThrowIfCancellationRequested();
        stream.Position = 0;
        using var managed = new SKManagedStream(stream, false);
        using var codec = SKCodec.Create(managed);
        if (codec is null || codec.Info.Width <= 0 || codec.Info.Height <= 0 || (long)codec.Info.Width * codec.Info.Height > MaxPixels)
            throw new BizException(400, "bad_image", "圖片損壞或尺寸過大，請縮小後再上傳。");
        using var decoded = new SKBitmap(new SKImageInfo(codec.Info.Width, codec.Info.Height, SKColorType.Rgba8888, SKAlphaType.Premul));
        if (codec.GetPixels(decoded.Info, decoded.GetPixels()) is not (SKCodecResult.Success or SKCodecResult.IncompleteInput))
            throw new BizException(400, "bad_image", "圖片損壞或格式不正確。");
        using var upright = Orient(decoded, codec.EncodedOrigin);
        var scale = Math.Min(1d, (double)maxSide / Math.Max(upright.Width, upright.Height));
        var w = Math.Max(1, (int)Math.Round(upright.Width * scale));
        var h = Math.Max(1, (int)Math.Round(upright.Height * scale));
        using var sized = scale < 1 ? upright.Resize(new SKImageInfo(w, h), new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear)) : upright.Copy();
        using var data = sized.Encode(SKEncodedImageFormat.Webp, quality);
        stream.Position = 0;
        return Task.FromResult((data.ToArray(), sized.Width, sized.Height));
    }

    /// <summary>Applies the EXIF orientation to the pixels (phone screenshots and photos are often stored rotated).</summary>
    private static SKBitmap Orient(SKBitmap src, SKEncodedOrigin origin)
    {
        if (origin is SKEncodedOrigin.TopLeft or SKEncodedOrigin.Default) return src.Copy();
        var swap = origin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        var dst = new SKBitmap(swap ? src.Height : src.Width, swap ? src.Width : src.Height, src.ColorType, src.AlphaType);
        using var canvas = new SKCanvas(dst);
        float W = src.Width, H = src.Height;
        // dest = M · src, with x' = sx·x + kx·y + tx and y' = ky·x + sy·y + ty
        var m = origin switch
        {
            SKEncodedOrigin.TopRight => new SKMatrix(-1, 0, W, 0, 1, 0, 0, 0, 1),     // mirror horizontally
            SKEncodedOrigin.BottomRight => new SKMatrix(-1, 0, W, 0, -1, H, 0, 0, 1), // rotate 180°
            SKEncodedOrigin.BottomLeft => new SKMatrix(1, 0, 0, 0, -1, H, 0, 0, 1),   // mirror vertically
            SKEncodedOrigin.LeftTop => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1),       // transpose
            SKEncodedOrigin.RightTop => new SKMatrix(0, -1, H, 1, 0, 0, 0, 0, 1),     // rotate 90° clockwise
            SKEncodedOrigin.RightBottom => new SKMatrix(0, -1, H, -1, 0, W, 0, 0, 1), // transverse
            SKEncodedOrigin.LeftBottom => new SKMatrix(0, 1, 0, -1, 0, W, 0, 0, 1),   // rotate 90° counter-clockwise
            _ => SKMatrix.Identity,
        };
        canvas.SetMatrix(m);
        using var image = SKImage.FromBitmap(src);
        canvas.DrawImage(image, 0, 0, new SKSamplingOptions(SKFilterMode.Nearest));
        return dst;
    }

    public static Task<string> MakeLqipAsync(Stream stream, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        stream.Position = 0;
        using var managed = new SKManagedStream(stream, false);
        using var codec = SKCodec.Create(managed);
        if (codec is null || codec.Info.Width <= 0 || codec.Info.Height <= 0 || (long)codec.Info.Width * codec.Info.Height > MaxPixels)
            throw new BizException(400, "bad_image", "圖片損壞或尺寸過大，請縮小後再上傳。");
        using var bitmap = new SKBitmap(codec.Info);
        if (codec.GetPixels(bitmap.Info, bitmap.GetPixels()) != SKCodecResult.Success)
            throw new BizException(400, "bad_image", "圖片損壞或格式不正確。");
        var scale = Math.Min(1d, 16d / Math.Max(bitmap.Width, bitmap.Height));
        var width = Math.Max(1, (int)Math.Round(bitmap.Width * scale));
        var height = Math.Max(1, (int)Math.Round(bitmap.Height * scale));
        using var preview = bitmap.Resize(new SKImageInfo(width, height), new SKSamplingOptions(SKFilterMode.Linear));
        using var encoded = preview.Encode(SKEncodedImageFormat.Jpeg, 40);
        stream.Position = 0;
        return Task.FromResult("data:image/jpeg;base64," + Convert.ToBase64String(encoded.ToArray()));
    }
}
