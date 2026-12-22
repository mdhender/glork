package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addStoryToProjects(ctx context.Context) error {
	return schema.Alter(ctx, "projects", func(table *schema.Blueprint) {
		table.Text("premise").Default("")
		table.Text("initial_situation").Default("")
		table.Text("first_turn").Default("")
		table.Text("second_turn").Default("")
		table.Text("third_turn").Default("")
		table.Text("resolution").Default("")
	})
}
