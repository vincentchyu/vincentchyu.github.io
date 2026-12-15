package neodb

import (
	neodbsdk "github.com/vincentchyu/neodb-go"
)

// Item 表示写入博客静态 JSON 的条目信息（保持既有序列化契约）。
type Item struct {
	UUID           string                    `json:"uuid"`
	Title          string                    `json:"title"`
	LocalizedTitle []neodbsdk.LocalizedText  `json:"localized_title,omitempty"`
	Cover          string                    `json:"cover_image_url"`
	Category       string                    `json:"category"`
	Brief          string                    `json:"-,omitempty"`
	URL            string                    `json:"url,omitempty"`
	Rating         float64                   `json:"rating,omitempty"`
	ReleaseDate    string                    `json:"release_date,omitempty"`
}

// Record 表示写入博客静态 JSON 的个人标记记录（保持既有序列化契约）。
type Record struct {
	Item        Item   `json:"item"`
	CreatedTime string `json:"created_time"`
	CommentText string `json:"comment_text,omitempty"` // 个人短评
	RatingGrade int    `json:"rating_grade,omitempty"` // 个人评分
	ShelfType   string `json:"-"`
	Visibility  int    `json:"-"`
	PostID      int64  `json:"-"`
}
