package glork

import (
    "go.laravel.com/inertia"
    "go.laravel.com/web"
)

// Show renders the original Glork Snowflake Method wireframe.
// Data is intentionally local to React until persistent models are implemented.
func Show(*web.Request) *web.Response {
    return inertia.Render("Glork", inertia.Props{})
}
