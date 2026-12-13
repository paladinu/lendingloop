using Api.Models;
using MongoDB.Driver;
using System.Security.Claims;

namespace Api.Services;

/// <summary>
/// Maps a validated Cognito ID token to a local User document.
/// Looks up by Cognito sub, then links an existing account by verified email,
/// otherwise creates a new user on first sign-in.
/// </summary>
public interface ICognitoUserResolver
{
    Task<User?> ResolveAsync(ClaimsPrincipal principal);
}

public class CognitoUserResolver : ICognitoUserResolver
{
    private readonly IUserService _userService;
    private readonly ILogger<CognitoUserResolver> _logger;

    public CognitoUserResolver(IUserService userService, ILogger<CognitoUserResolver> logger)
    {
        _userService = userService;
        _logger = logger;
    }

    public async Task<User?> ResolveAsync(ClaimsPrincipal principal)
    {
        // Only ID tokens carry the profile claims we need.
        if (principal.FindFirst("token_use")?.Value != "id")
        {
            _logger.LogWarning("Rejected Cognito token: token_use is not 'id'");
            return null;
        }

        var sub = principal.FindFirst("sub")?.Value
                  ?? principal.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (string.IsNullOrEmpty(sub))
        {
            return null;
        }

        var existing = await _userService.GetUserByCognitoSubAsync(sub);
        if (existing != null)
        {
            return existing;
        }

        var email = (principal.FindFirst("email") ?? principal.FindFirst(ClaimTypes.Email))?.Value;
        var emailVerified = string.Equals(principal.FindFirst("email_verified")?.Value, "true", StringComparison.OrdinalIgnoreCase);

        // Never link or create accounts on an email the identity provider has not verified.
        if (string.IsNullOrWhiteSpace(email) || !emailVerified)
        {
            _logger.LogWarning("Rejected Cognito token: email missing or not verified");
            return null;
        }

        var byEmail = await _userService.GetUserByEmailAsync(email);
        if (byEmail != null)
        {
            if (!string.IsNullOrEmpty(byEmail.CognitoSub) && byEmail.CognitoSub != sub)
            {
                _logger.LogWarning("Rejected Cognito token: email already linked to another identity");
                return null;
            }

            byEmail.CognitoSub = sub;
            byEmail.IsEmailVerified = true;
            byEmail.LastLoginAt = DateTime.UtcNow;
            await _userService.UpdateUserAsync(byEmail.Id!, byEmail);
            _logger.LogInformation("Linked existing user {UserId} to Cognito identity", byEmail.Id);
            return byEmail;
        }

        var user = new User
        {
            Email = email,
            CognitoSub = sub,
            FirstName = principal.FindFirst("given_name")?.Value ?? string.Empty,
            LastName = principal.FindFirst("family_name")?.Value ?? string.Empty,
            IsEmailVerified = true,
            LastLoginAt = DateTime.UtcNow
        };

        try
        {
            return await _userService.CreateUserAsync(user);
        }
        catch (MongoWriteException ex) when (ex.WriteError.Category == ServerErrorCategory.DuplicateKey)
        {
            // A parallel first request created the user; read it back.
            return await _userService.GetUserByCognitoSubAsync(sub)
                   ?? await _userService.GetUserByEmailAsync(email);
        }
    }
}
