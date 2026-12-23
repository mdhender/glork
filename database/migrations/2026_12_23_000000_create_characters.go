package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createCharacters(ctx context.Context) error {
	// Reserve only the UUID after a worksheet or its project is deleted.
	if err := schema.Create(ctx, "character_ids", func(table *schema.Blueprint) {
		table.String("uuid").Primary()
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "characters", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("project_id").Constrained().CascadeOnDelete()
		table.Index("project_id", "id")
		table.String("uuid").Unique()
		table.Foreign("uuid").References("character_ids", "uuid")
		table.Text("name")
		table.Text("role").Default("")
		table.Text("arc_summary").Default("")
		table.Text("motivation").Default("")
		table.Text("objective").Default("")
		table.Text("opposition").Default("")
		table.Text("transformation").Default("")
		table.Text("personal_synopsis").Default("")
	})
}
