package neodb

import (
	"context"
	"log"
	"net/http"
	"time"

	neodbsdk "github.com/vincentchyu/neodb-go"
)

const userAgent = "vincentchyu-github-pages-neodb-fetcher/1.0"

// Client 为博客项目对 github.com/vincentchyu/neodb-go 的薄包装。
type Client struct {
	sdk *neodbsdk.Client
}

// NewClient 使用指定 HTTP 客户端与 NeoDB API Token 初始化客户端。
func NewClient(httpClient *http.Client, token string) *Client {
	opts := []neodbsdk.Option{
		neodbsdk.WithToken(token),
		neodbsdk.WithUserAgent(userAgent),
		neodbsdk.WithRequestInterval(200 * time.Millisecond),
	}
	if httpClient != nil {
		opts = append(opts, neodbsdk.WithHTTPClient(httpClient))
	}
	return &Client{
		sdk: neodbsdk.NewClient(opts...),
	}
}

// FetchAllRecords 拉取指定分类下的全部已完成记录并规整为博客静态数据格式。
func (c *Client) FetchAllRecords(category string) ([]Record, error) {
	shelfRecords, err := c.sdk.ListAllMyShelf(
		context.Background(),
		neodbsdk.ShelfComplete,
		neodbsdk.Category(category),
	)
	if err != nil {
		return nil, err
	}
	return convertShelfRecords(shelfRecords), nil
}

// EnrichReleaseDates 为缺少发行/出版日期的记录补全详情日期。
func (c *Client) EnrichReleaseDates(category string, records []Record) {
	if len(records) == 0 || !supportsDetailCategory(category) {
		return
	}

	ctx := context.Background()
	for i := range records {
		if records[i].Item.ReleaseDate != "" || records[i].Item.UUID == "" {
			continue
		}

		detail, err := c.sdk.GetItemDetail(ctx, neodbsdk.Category(category), records[i].Item.UUID)
		if err != nil {
			log.Printf("  ⚠ %s %s release date skipped: %v", category, records[i].Item.UUID, err)
			continue
		}
		records[i].Item.ReleaseDate = detail.BestReleaseDate()
	}
}

func supportsDetailCategory(category string) bool {
	switch neodbsdk.Category(category) {
	case neodbsdk.CategoryMusic, neodbsdk.CategoryBook, neodbsdk.CategoryMovie, neodbsdk.CategoryTV, neodbsdk.CategoryGame:
		return true
	default:
		return false
	}
}
