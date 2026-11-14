using IrisStudio.Api.Services;
using SkiaSharp;

namespace IrisStudio.Api.Tests;

/// <summary>課堂筆記 building blocks that need no database: the HTML allow-list and the WebP conversion.</summary>
public class LessonNoteTests
{
    [Fact]
    public void Clean_keeps_only_the_editor_formatting()
    {
        var html = NoteHtml.Clean("<b onclick=\"x()\">換聲區</b><script>alert(1)</script><a href=\"//evil\">連結</a><ul><li style=\"color:red\">唇顫音</li></ul>");
        Assert.Equal("<b>換聲區</b>連結<ul><li>唇顫音</li></ul>", html);
    }

    [Fact]
    public void Clean_escapes_stray_angle_brackets_and_PlainText_sees_empty_notes()
    {
        Assert.Equal("1 &lt; 2", NoteHtml.Clean("1 < 2"));
        Assert.Equal("", NoteHtml.PlainText(NoteHtml.Clean("<p><br></p>")));
    }

    [Fact]
    public async Task ToWebp_limits_the_long_side_and_keeps_the_aspect_ratio()
    {
        using var bmp = new SKBitmap(3000, 1500);
        bmp.Erase(SKColors.White);
        using var png = bmp.Encode(SKEncodedImageFormat.Png, 100);
        using var input = new MemoryStream(png.ToArray());

        var (bytes, w, h) = await ImageService.ToWebpAsync(input, CancellationToken.None);

        Assert.Equal((2000, 1000), (w, h));
        Assert.Equal("image/webp", await ImageService.DetectAsync(new MemoryStream(bytes), CancellationToken.None));
    }
}
