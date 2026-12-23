package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/characters"
	"app/handlers/projects"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", projects.Index)
	route.Post("/projects", projects.Store)
	route.Get("/projects/{project}", projects.Show)
	route.Get("/projects/{project}/settings", projects.Edit)
	route.Get("/projects/{project}/steps/{step}", projects.Show)
	route.Put("/projects/{project}", projects.Update)
	route.Delete("/projects/{project}/characters/{id}", characters.Destroy)
	route.Delete("/projects/{project}", projects.Destroy)

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
