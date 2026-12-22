package projects

import (
	"net/http"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type summary struct {
	ID       int64  `json:"id"`
	Title    string `json:"title"`
	Archived bool   `json:"archived"`
	Version  int64  `json:"version"`
}

func Index(r *web.Request) *web.Response {
	return render(r, nil, 0)
}

func Show(r *web.Request) *web.Response {
	var step int64
	if r.PathValue("step") != "" {
		n, err := r.PathInt("step")
		if err != nil || n < 1 || n > models.StepCount {
			return web.Abort(http.StatusNotFound)
		}
		step = n
	}
	return workspace(r, step)
}

func Edit(r *web.Request) *web.Response { return workspace(r, -1) }

func workspace(r *web.Request, step int64) *web.Response {
	p, err := model.FromRoute[models.Project](r)
	if err != nil {
		return web.Fail(err)
	}
	return render(r, &p, step)
}

func render(r *web.Request, p *models.Project, step int64) *web.Response {
	items, err := db.Table("projects").Select("id", "title", "archived", "version").
		OrderByDesc("updated_at").OrderByDesc("id").Get[summary](r)
	if err != nil {
		return web.Fail(err)
	}
	active, archived := []summary{}, []summary{}
	for _, s := range items {
		if s.Archived {
			archived = append(archived, s)
		} else {
			active = append(active, s)
		}
	}
	return inertia.Render("Glork", inertia.Props{"projects": active, "archived": archived, "project": p, "step": step})
}

type newProject struct {
	Title      string  `json:"title"`
	CreationID *string `json:"creation_id"`
}

func (f *newProject) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Required, rule.Max(255)),
		rule.Field(&f.CreationID, rule.UUID),
	)
}

func Store(r *web.Request) *web.Response {
	f, err := r.Validate[newProject]()
	if err != nil {
		return web.Fail(err)
	}
	p := models.NewProject(f.Title)
	p.CreationID = f.CreationID
	if err := model.Create(r, &p); err != nil {
		if f.CreationID == nil || !db.IsUniqueViolation(err) {
			return web.Fail(err)
		}
		existing, err := model.Query[models.Project]().WhereEq("creation_id", *f.CreationID).First(r)
		if err != nil {
			return web.Fail(err)
		}
		return web.JSON(existing)
	}
	return web.Created(p)
}

type editProject struct {
	Title            string                       `json:"title"`
	Author           string                       `json:"author"`
	Genre            string                       `json:"genre"`
	TargetWords      *int64                       `json:"target_words"`
	Notes            string                       `json:"notes"`
	Premise          validation.Sometimes[string] `json:"premise"`
	InitialSituation validation.Sometimes[string] `json:"initial_situation"`
	FirstTurn        validation.Sometimes[string] `json:"first_turn"`
	SecondTurn       validation.Sometimes[string] `json:"second_turn"`
	ThirdTurn        validation.Sometimes[string] `json:"third_turn"`
	Resolution       validation.Sometimes[string] `json:"resolution"`
	Archived         *bool                        `json:"archived"`
	Progress         []string                     `json:"progress"`
	Version          int64                        `json:"version"`
}

func (f *editProject) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Required, rule.Max(255)),
		rule.Field(&f.TargetWords, rule.Min(0), rule.Max(1<<53-1)),
		rule.Field(&f.Archived, rule.Required),
		rule.Field(&f.Progress, rule.Required, rule.Size(models.StepCount), rule.Each(rule.Required, rule.In("Not started", "In progress", "Complete", "Skipped"))),
		rule.Field(&f.Version, rule.Required, rule.Min(1)),
	)
}

func Update(r *web.Request) *web.Response {
	id, err := r.PathInt("project")
	if err != nil {
		return web.Fail(err)
	}
	f, err := r.Validate[editProject]()
	if err != nil {
		return web.Fail(err)
	}
	count, err := model.Query[models.Project]().WhereEq("id", id).WhereEq("version", f.Version).Update(r, db.Values{
		"title": f.Title, "author": f.Author, "genre": f.Genre, "target_words": f.TargetWords, "notes": f.Notes,
		"premise": f.Premise, "initial_situation": f.InitialSituation, "first_turn": f.FirstTurn,
		"second_turn": f.SecondTurn, "third_turn": f.ThirdTurn, "resolution": f.Resolution,
		"archived": *f.Archived, "progress": db.NewJSON(f.Progress), "version": f.Version + 1,
	})
	if err != nil {
		return web.Fail(err)
	}
	if count == 0 {
		return writeConflict(r, id)
	}
	p, err := model.Find[models.Project](r, id)
	if err != nil {
		return web.Fail(err)
	}
	if p.Version != f.Version+1 {
		return web.Abort(http.StatusConflict)
	}
	return web.JSON(p)
}

type deletion struct {
	Version int64 `json:"version"`
}

func Destroy(r *web.Request) *web.Response {
	id, err := r.PathInt("project")
	if err != nil {
		return web.Fail(err)
	}
	f, err := r.Bind[deletion]()
	if err != nil {
		return web.Fail(err)
	}
	count, err := model.Query[models.Project]().WhereEq("id", id).WhereEq("version", f.Version).Delete(r)
	if err != nil {
		return web.Fail(err)
	}
	if count == 0 {
		return writeConflict(r, id)
	}
	return web.NoContent()
}

func writeConflict(r *web.Request, id int64) *web.Response {
	exists, err := model.Query[models.Project]().WhereEq("id", id).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if !exists {
		return web.Abort(http.StatusNotFound)
	}
	return web.Abort(http.StatusConflict)
}
