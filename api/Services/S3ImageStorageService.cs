using Amazon.S3;
using Amazon.S3.Model;

namespace Api.Services;

/// <summary>Stores images in an S3 bucket and returns their public URL.</summary>
public class S3ImageStorageService : IImageStorageService
{
    private readonly IAmazonS3 _s3;
    private readonly string _bucket;
    private readonly string _prefix;
    private readonly string _publicBaseUrl;

    public S3ImageStorageService(IAmazonS3 s3, IConfiguration configuration)
    {
        _s3 = s3;
        _bucket = configuration["S3:BucketName"]
            ?? throw new InvalidOperationException("S3:BucketName is not configured.");
        _prefix = (configuration["S3:KeyPrefix"] ?? "images").Trim('/');
        var region = configuration["S3:Region"] ?? "us-east-1";
        _publicBaseUrl = (configuration["S3:PublicBaseUrl"]
            ?? $"https://{_bucket}.s3.{region}.amazonaws.com").TrimEnd('/');
    }

    public async Task<string> SaveAsync(Stream content, string extension, string contentType, CancellationToken ct = default)
    {
        var key = $"{_prefix}/{Guid.NewGuid()}{extension}";
        await _s3.PutObjectAsync(new PutObjectRequest
        {
            BucketName = _bucket,
            Key = key,
            InputStream = content,
            ContentType = contentType,
            AutoCloseStream = false
        }, ct);
        return $"{_publicBaseUrl}/{key}";
    }

    public async Task DeleteAsync(string imageUrl, CancellationToken ct = default)
    {
        if (!imageUrl.StartsWith(_publicBaseUrl, StringComparison.OrdinalIgnoreCase))
        {
            return;
        }
        var key = imageUrl[_publicBaseUrl.Length..].TrimStart('/');
        await _s3.DeleteObjectAsync(_bucket, key, ct);
    }
}
