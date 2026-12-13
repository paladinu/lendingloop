using Api.Models;
using Api.Services;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using System.Security.Claims;
using Xunit;

namespace Api.Tests;

public class CognitoUserResolverTests
{
    private readonly Mock<IUserService> _users = new();
    private readonly CognitoUserResolver _resolver;

    public CognitoUserResolverTests()
    {
        _resolver = new CognitoUserResolver(_users.Object, NullLogger<CognitoUserResolver>.Instance);
    }

    private static ClaimsPrincipal Principal(string tokenUse = "id", string sub = "sub-1",
        string? email = "a@b.com", string emailVerified = "true")
    {
        var claims = new List<Claim> { new("token_use", tokenUse), new("sub", sub),
            new("given_name", "Ann"), new("family_name", "Lee"), new("email_verified", emailVerified) };
        if (email != null) claims.Add(new Claim("email", email));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "test"));
    }

    [Fact]
    public async Task Rejects_non_id_token()
    {
        Assert.Null(await _resolver.ResolveAsync(Principal(tokenUse: "access")));
    }

    [Fact]
    public async Task Returns_existing_user_by_sub()
    {
        var user = new User { Id = "1", CognitoSub = "sub-1" };
        _users.Setup(u => u.GetUserByCognitoSubAsync("sub-1")).ReturnsAsync(user);
        Assert.Same(user, await _resolver.ResolveAsync(Principal()));
    }

    [Fact]
    public async Task Rejects_unverified_email()
    {
        Assert.Null(await _resolver.ResolveAsync(Principal(emailVerified: "false")));
        _users.Verify(u => u.CreateUserAsync(It.IsAny<User>()), Times.Never);
    }

    [Fact]
    public async Task Links_existing_user_by_verified_email()
    {
        var user = new User { Id = "1", Email = "a@b.com" };
        _users.Setup(u => u.GetUserByEmailAsync("a@b.com")).ReturnsAsync(user);
        var result = await _resolver.ResolveAsync(Principal());
        Assert.Equal("sub-1", result!.CognitoSub);
        _users.Verify(u => u.UpdateUserAsync("1", user), Times.Once);
    }

    [Fact]
    public async Task Rejects_email_linked_to_other_identity()
    {
        _users.Setup(u => u.GetUserByEmailAsync("a@b.com"))
            .ReturnsAsync(new User { Id = "1", Email = "a@b.com", CognitoSub = "other" });
        Assert.Null(await _resolver.ResolveAsync(Principal()));
    }

    [Fact]
    public async Task Creates_new_user_on_first_sign_in()
    {
        _users.Setup(u => u.CreateUserAsync(It.IsAny<User>())).ReturnsAsync((User u) => { u.Id = "9"; return u; });
        var result = await _resolver.ResolveAsync(Principal());
        Assert.Equal("9", result!.Id);
        Assert.Equal("Ann", result.FirstName);
        Assert.True(result.IsEmailVerified);
    }
}
