package projects

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"unicode"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
	"golang.org/x/text/unicode/norm"

	"app/actions"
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
	id, err := r.PathInt("project")
	if err != nil {
		return web.Fail(err)
	}
	var response *web.Response
	err = db.Transaction(r, func(ctx context.Context) error {
		p, err := model.Find[models.Project](ctx, id)
		if err != nil {
			return err
		}
		if err := p.LoadCharacters(ctx); err != nil {
			return err
		}
		response = render(ctx, &p, step)
		return nil
	})
	if err != nil {
		return web.Fail(err)
	}
	return response
}

func render(r context.Context, p *models.Project, step int64) *web.Response {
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
		rule.Field(&f.Title, rule.Required, rule.Max(255), rule.Func(visibleTitle)),
		rule.Field(&f.CreationID, rule.UUID),
	)
}

func Store(r *web.Request) *web.Response {
	f, err := r.Validate[newProject]()
	if err != nil {
		return web.Fail(err)
	}
	p := models.NewProject(norm.NFC.String(f.Title))
	p.CreationID = f.CreationID
	if err := model.Create(r, &p); err != nil {
		if f.CreationID == nil || !db.IsUniqueViolation(err) {
			return web.Fail(err)
		}
		var existing models.Project
		err := db.Transaction(r, func(ctx context.Context) error {
			var err error
			existing, err = model.Query[models.Project]().WhereEq("creation_id", *f.CreationID).First(ctx)
			if err != nil {
				return err
			}
			return existing.LoadCharacters(ctx)
		})
		if err != nil {
			return web.Fail(err)
		}
		return web.JSON(existing)
	}
	return web.Created(p)
}

type editProject struct {
	Title            string                       `json:"title"`
	Author           validation.Sometimes[string] `json:"author"`
	Genre            validation.Sometimes[string] `json:"genre"`
	TargetWords      validation.Sometimes[*int64] `json:"target_words"`
	Notes            validation.Sometimes[string] `json:"notes"`
	Premise          validation.Sometimes[string] `json:"premise"`
	InitialSituation validation.Sometimes[string] `json:"initial_situation"`
	FirstTurn        validation.Sometimes[string] `json:"first_turn"`
	SecondTurn       validation.Sometimes[string] `json:"second_turn"`
	ThirdTurn        validation.Sometimes[string] `json:"third_turn"`
	Resolution       validation.Sometimes[string] `json:"resolution"`
	Archived         *bool                        `json:"archived"`
	Progress         []string                     `json:"progress"`
	Version          int64                        `json:"version"`
	CharacterChanges validation.Sometimes[any]    `json:"character_changes"`
}

func (f *editProject) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Required, rule.Max(255), rule.Func(visibleTitle)),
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
	changes, invalid := characterChanges(f.CharacterChanges)
	if invalid != nil {
		return invalid
	}
	p, err := actions.SaveProject(r, id, f.Version, db.Values{
		"title": norm.NFC.String(f.Title), "author": f.Author, "genre": f.Genre, "target_words": f.TargetWords, "notes": f.Notes,
		"premise": f.Premise, "initial_situation": f.InitialSituation, "first_turn": f.FirstTurn,
		"second_turn": f.SecondTurn, "third_turn": f.ThirdTurn, "resolution": f.Resolution,
		"archived": *f.Archived, "progress": db.NewJSON(f.Progress),
	}, changes)
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(p)
}

func visibleTitle(_ context.Context, field validation.Field) error {
	if blankName(field.String()) {
		return field.Fail("Enter a working title.")
	}
	return nil
}

// An identifier needs a visible letter or digit. Hangul fillers are letters that render blank.
func blankName(name string) bool {
	return !strings.ContainsFunc(name, func(r rune) bool {
		return (unicode.IsLetter(r) || unicode.IsNumber(r)) && !unicode.Is(unicode.Other_Default_Ignorable_Code_Point, r)
	})
}

// Check the JSON types before Laravel can coerce form-style booleans or indexed objects.
func characterChanges(input validation.Sometimes[any]) ([]actions.CharacterChange, *web.Response) {
	if !input.Present {
		return nil, nil
	}
	items, ok := input.Value.([]any)
	if !ok {
		return nil, web.Invalid("character_changes", "Expected a list of character changes.")
	}
	seen := make(map[string]bool)
	changes := make([]actions.CharacterChange, 0, len(items))
	for i, item := range items {
		key := fmt.Sprintf("character_changes.%d", i)
		data, _ := item.(map[string]any)
		id, _ := data["id"].(string)
		if !actions.ValidCharacterID(id) || seen[id] {
			return nil, web.Invalid(key+".id", "Expected a distinct lowercase UUID.")
		}
		seen[id] = true
		create, ok := data["create"].(bool)
		if !ok {
			return nil, web.Invalid(key+".create", "Expected a boolean.")
		}
		fields := db.Values{}
		for field, value := range data {
			switch field {
			case "id", "create":
				continue
			case "name", "role", "arc_summary", "motivation", "objective", "opposition", "transformation", "personal_synopsis":
				text, ok := value.(string)
				if !ok {
					return nil, web.Invalid(key+"."+field, "Expected text.")
				}
				if field == "name" {
					text = norm.NFC.String(text)
				}
				fields[field] = text
			default:
				return nil, web.Invalid(key, "Unknown worksheet field.")
			}
		}
		if name, sent := fields["name"].(string); (create || sent) && blankName(name) {
			return nil, web.Invalid(key+".name", "A character name is required.")
		}
		if len(fields) == 0 {
			return nil, web.Invalid(key, "Expected a worksheet field.")
		}
		changes = append(changes, actions.CharacterChange{ID: id, Create: create, Fields: fields})
	}
	return changes, nil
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
		return web.Fail(actions.ProjectConflict(r, id))
	}
	return web.NoContent()
}
