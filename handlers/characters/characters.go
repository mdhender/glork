package characters

import (
	"go.laravel.com/db"
	"go.laravel.com/web"

	"app/actions"
)

type deletion struct {
	Version int64 `json:"version"`
}

func Destroy(r *web.Request) *web.Response {
	projectID, err := r.PathInt("project")
	if err != nil {
		return web.Fail(err)
	}
	id := r.PathValue("id")
	if !actions.ValidCharacterID(id) {
		return web.Invalid("id", "Expected a lowercase character UUID.")
	}
	f, err := r.Bind[deletion]()
	if err != nil {
		return web.Fail(err)
	}
	if f.Version < 1 {
		return web.Invalid("version", "A project version is required.")
	}
	p, err := actions.SaveProject(r, projectID, f.Version, db.Values{}, []actions.CharacterChange{{ID: id, Delete: true}})
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(p)
}
