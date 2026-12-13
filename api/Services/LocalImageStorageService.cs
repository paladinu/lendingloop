namespace Api.Services;

/// <summary>Stores images on local disk. Used for development when S3 is not configured.</summary>
public class LocalImageStorageService : IImageStorageService
{
    private readonly string _uploadPath;
    private readonly string _fullPath;

    public LocalImageStorageService(IConfiguration configuration, IWebHostEnvironment environment)
    {
        _uploadPath = configuration["FileStorage:UploadPath"] ?? "uploads/images";
        _fullPath = Path.Combine(environment.ContentRootPath, _uploadPath);
    }

    public async Task<string> SaveAsync(Stream content, string extension, string contentType, CancellationToken ct = default)
    {
        Directory.CreateDirectory(_fullPath);
        var name = $"{Guid.NewGuid()}{extension}";
        await using var file = new FileStream(Path.Combine(_fullPath, name), FileMode.Create);
        await content.CopyToAsync(file, ct);
        return $"/{_uploadPath}/{name}";
    }

    public Task DeleteAsync(string imageUrl, CancellationToken ct = default)
    {
        var name = Path.GetFileName(imageUrl);
        var path = Path.Combine(_fullPath, name);
        if (File.Exists(path))
        {
            File.Delete(path);
        }
        return Task.CompletedTask;
    }
}
