using Microsoft.JSInterop;

namespace RouteTrace.Web;

// Identify the failing browser operation without including its arguments.
// Preserve cancellation and disconnection for callers with teardown handling.
internal static class BrowserInterop
{
    public static async ValueTask<T> CallAsync<T>(
        this IJSRuntime js, string identifier, params object?[] args)
    {
        try
        {
            return await js.InvokeAsync<T>(identifier, args);
        }
        catch (JSException error)
        {
            throw Failure(identifier, error);
        }
    }

    public static async ValueTask<T> CallAsync<T>(
        this IJSRuntime js, string identifier, CancellationToken cancellationToken, params object?[] args)
    {
        try
        {
            return await js.InvokeAsync<T>(identifier, cancellationToken, args);
        }
        catch (JSException error)
        {
            throw Failure(identifier, error);
        }
    }

    public static async ValueTask CallVoidAsync(
        this IJSRuntime js, string identifier, params object?[] args)
    {
        try
        {
            await js.InvokeVoidAsync(identifier, args);
        }
        catch (JSException error)
        {
            throw Failure(identifier, error);
        }
    }

    public static async ValueTask<T> CallAsync<T>(
        this IJSObjectReference js, string identifier, params object?[] args)
    {
        try
        {
            return await js.InvokeAsync<T>(identifier, args);
        }
        catch (JSException error)
        {
            throw Failure(identifier, error);
        }
    }

    public static async ValueTask<T> CallAsync<T>(
        this IJSObjectReference js, string identifier, CancellationToken cancellationToken, params object?[] args)
    {
        try
        {
            return await js.InvokeAsync<T>(identifier, cancellationToken, args);
        }
        catch (JSException error)
        {
            throw Failure(identifier, error);
        }
    }

    public static async ValueTask CallVoidAsync(
        this IJSObjectReference js, string identifier, params object?[] args)
    {
        try
        {
            await js.InvokeVoidAsync(identifier, args);
        }
        catch (JSException error)
        {
            throw Failure(identifier, error);
        }
    }

    public static async ValueTask CallVoidAsync(
        this IJSObjectReference js, string identifier, CancellationToken cancellationToken, params object?[] args)
    {
        try
        {
            await js.InvokeVoidAsync(identifier, cancellationToken, args);
        }
        catch (JSException error)
        {
            throw Failure(identifier, error);
        }
    }

    private static JSException Failure(string identifier, JSException error) =>
        new($"Browser operation '{identifier}' failed.", error);
}
