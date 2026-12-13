namespace Api.Services;

public interface IImageStorageService
{
    /// <summary>Saves the image and returns the URL (or root-relative path) to store on the item.</summary>
    Task<string> SaveAsync(Stream content, string extension, string contentType, CancellationToken ct = default);

    /// <summary>Deletes a previously saved image. Missing images are ignored.</summary>
    Task DeleteAsync(string imageUrl, CancellationToken ct = default);
}
